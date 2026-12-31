package community

import (
	"encoding/json"
	"errors"
	"html"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// Handler serves public community reading endpoints and authenticated commenting/admin management.
type Handler struct {
	repo  *Repository
	audit *audit.Service

	imagePrefixes []string
	forumEnabled  ForumEnabledFunc
}

// NewHandler creates a community HTTP handler.
func NewHandler(repo *Repository, auditSvc *audit.Service) *Handler {
	return &Handler{repo: repo, audit: auditSvc}
}

// RegisterRoutes mounts public reading and authenticated commenting routes under /api/v1.
func (h *Handler) RegisterRoutes(r chi.Router, authMiddleware, optionalAuthMiddleware func(http.Handler) http.Handler) {
	r.With(h.whenForumOpen).Get("/posts", h.ListPublicPosts)
	r.With(h.whenForumOpen).Get("/posts/{slug}", h.GetPublicPost)
	likeLimiter := httpx.RateLimit(60, time.Minute)
	r.With(h.whenForumOpen, optionalAuthMiddleware, likeLimiter).Post("/posts/{slug}/like", h.LikePost)
	r.With(h.whenForumOpen, optionalAuthMiddleware, likeLimiter).Post("/comments/{id}/like", h.LikeComment)

	commentLimiter := httpx.RateLimit(10, time.Minute)
	r.Group(func(auth chi.Router) {
		auth.Use(h.whenForumOpen, authMiddleware)
		auth.With(commentLimiter).Post("/posts/{slug}/comments", h.CreateComment)
	})
}

// RegisterAdminRoutes mounts admin post & moderation endpoints under /api/v1/admin.
func (h *Handler) RegisterAdminRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler) {
	r.Group(func(admin chi.Router) {
		admin.Use(authMiddleware)
		admin.Get("/posts", h.AdminListPosts)
		admin.Get("/posts/{id}/detail", h.AdminGetPostDetail)
		admin.Post("/posts", h.AdminCreatePost)
		admin.Put("/posts/{id}", h.AdminUpdatePost)
		admin.Delete("/posts/{id}", h.AdminDeletePost)
		admin.Get("/posts/{id}/comments", h.AdminListComments)
		admin.Post("/posts/{slug}/comments", h.CreateComment)
		admin.Patch("/comments/{id}/toggle-hide", h.AdminToggleHideComment)
		admin.Delete("/comments/{id}", h.AdminDeleteComment)
	})
}

func resolveVisitorKey(r *http.Request) string {
	if actor, err := authz.GetActor(r.Context()); err == nil && actor.ID != uuid.Nil {
		return "user:" + actor.ID.String()
	}
	if vid := strings.TrimSpace(r.Header.Get("X-Visitor-Id")); vid != "" {
		if len(vid) > 64 {
			vid = vid[:64]
		}
		return "visitor:" + vid
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	return "ip:" + host
}

// ListPublicPosts returns published articles for storefront readers without login.
func (h *Handler) ListPublicPosts(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	res, err := h.repo.ListPosts(r.Context(), true, q.Get("category"), q.Get("search"), page, limit, resolveVisitorKey(r))
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load posts")
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// GetPublicPost returns article detail, tagged products, and visible comments.
func (h *Handler) GetPublicPost(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	detail, err := h.repo.GetPostBySlug(r.Context(), slug, resolveVisitorKey(r))
	if err != nil {
		if errors.Is(err, ErrPostNotFound) {
			httpx.Error(w, http.StatusNotFound, "POST_NOT_FOUND", "Article does not exist")
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load article")
		return
	}
	httpx.JSON(w, http.StatusOK, detail)
}

// LikePost toggles helpful/like state on an article for the current visitor (and records user_id if logged in).
func (h *Handler) LikePost(w http.ResponseWriter, r *http.Request) {
	slug := chi.URLParam(r, "slug")
	var userID *uuid.UUID
	if actor, err := authz.GetActor(r.Context()); err == nil {
		id := actor.ID
		userID = &id
	}
	likes, liked, err := h.repo.ToggleLikePost(r.Context(), slug, resolveVisitorKey(r), userID)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "POST_NOT_FOUND", "Article not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"likesCount": likes, "liked": liked})
}

// AdminGetPostDetail returns full article content, tagged products, likers, and comments.
func (h *Handler) AdminGetPostDetail(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid post UUID")
		return
	}
	detail, err := h.repo.GetAdminPostDetail(r.Context(), id)
	if err != nil {
		if errors.Is(err, ErrPostNotFound) {
			httpx.Error(w, http.StatusNotFound, "POST_NOT_FOUND", "Article not found")
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load article detail")
		return
	}
	httpx.JSON(w, http.StatusOK, detail)
}

// LikeComment toggles helpful/like state on a comment for the current visitor.
func (h *Handler) LikeComment(w http.ResponseWriter, r *http.Request) {
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid comment UUID")
		return
	}
	var userID *uuid.UUID
	if actor, err := authz.GetActor(r.Context()); err == nil {
		uid := actor.ID
		userID = &uid
	}
	likes, liked, err := h.repo.ToggleLikeComment(r.Context(), id, resolveVisitorKey(r), userID)
	if err != nil {
		httpx.Error(w, http.StatusNotFound, "COMMENT_NOT_FOUND", "Comment not found")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"likesCount": likes, "liked": liked})
}

// CreateComment posts a sanitized comment from an authenticated user.
func (h *Handler) CreateComment(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Please login to comment")
		return
	}

	var in CreateCommentInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}
	rawContent := strings.TrimSpace(in.Content)
	cleanContent := html.EscapeString(rawContent)
	if (rawContent == "" && len(in.ImageURLs) == 0) || utf8.RuneCountInString(rawContent) > 1500 || !h.validImages(in.ImageURLs, maxCommentImages) {
		httpx.Error(w, http.StatusBadRequest, "INVALID_COMMENT", "Comment must be between 1 and 1500 characters")
		return
	}

	authorName := ""
	if actor.Role == "ADMIN" {
		authorName = "Kỹ Thuật Viên KV"
	} else {
		authorName = h.repo.GetUserDisplayName(r.Context(), actor.ID)
	}
	if authorName == "" {
		if parts := strings.Split(actor.Email, "@"); len(parts) > 0 && parts[0] != "" {
			authorName = parts[0]
		} else {
			authorName = actor.Email
		}
	}

	slug := chi.URLParam(r, "slug")
	comment, err := h.repo.CreateComment(r.Context(), slug, actor.ID, authorName, actor.Role, cleanContent, in.ParentID, in.ImageURLs)
	if err != nil {
		if errors.Is(err, ErrPostNotFound) {
			httpx.Error(w, http.StatusNotFound, "POST_NOT_FOUND", "Article not found")
			return
		}
		httpx.Error(w, http.StatusBadRequest, "COMMENT_FAILED", err.Error())
		return
	}

	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "POST_COMMENT_CREATE", EntityType: "POST", EntityID: slug,
			Description: "Commented on article " + slug, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"comment": comment})
}

// AdminListPosts returns paginated articles (50/page) including drafts.
func (h *Handler) AdminListPosts(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	q := r.URL.Query()
	page, _ := strconv.Atoi(q.Get("page"))
	limit, _ := strconv.Atoi(q.Get("limit"))
	if limit <= 0 {
		limit = 50
	}
	res, err := h.repo.ListPosts(r.Context(), false, q.Get("category"), q.Get("search"), page, limit, "")
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load admin posts")
		return
	}
	httpx.JSON(w, http.StatusOK, res)
}

// AdminCreatePost publishes or saves a new article.
func (h *Handler) AdminCreatePost(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	var in UpsertPostInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}
	if strings.TrimSpace(in.Title) == "" || strings.TrimSpace(in.Content) == "" {
		httpx.Error(w, http.StatusBadRequest, "INVALID_INPUT", "Title and content are required")
		return
	}
	created, err := h.repo.CreatePost(r.Context(), in)
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "CREATE_FAILED", err.Error())
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "POST_CREATE", EntityType: "POST", EntityID: created.Slug,
			Description: "Created article " + created.Title, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusCreated, map[string]any{"post": created})
}

// AdminUpdatePost updates an article.
func (h *Handler) AdminUpdatePost(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid post UUID")
		return
	}
	var in UpsertPostInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_BODY", "Invalid JSON payload")
		return
	}
	updated, err := h.repo.UpdatePost(r.Context(), id, in)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			httpx.Error(w, http.StatusNotFound, "POST_NOT_FOUND", "Article not found")
			return
		}
		httpx.Error(w, http.StatusBadRequest, "UPDATE_FAILED", err.Error())
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "POST_UPDATE", EntityType: "POST", EntityID: updated.Slug,
			Description: "Updated article " + updated.Title, IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"post": updated})
}

// AdminDeletePost removes an article.
func (h *Handler) AdminDeletePost(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid post UUID")
		return
	}
	if err := h.repo.DeletePost(r.Context(), id); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete post")
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "POST_DELETE", EntityType: "POST", EntityID: id.String(),
			Description: "Deleted article " + id.String(), IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// AdminListComments returns all comments (including hidden) for moderation.
func (h *Handler) AdminListComments(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid post UUID")
		return
	}
	comments, err := h.repo.ListComments(r.Context(), id, false, "")
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load comments")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"comments": comments})
}

// AdminToggleHideComment hides or unhides a comment.
func (h *Handler) AdminToggleHideComment(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid comment UUID")
		return
	}
	if err := h.repo.ToggleCommentHidden(r.Context(), id); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to moderate comment")
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "COMMENT_MODERATE", EntityType: "SYSTEM", EntityID: id.String(),
			Description: "Toggled comment visibility " + id.String(), IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "updated"})
}

// AdminDeleteComment deletes a comment permanently.
func (h *Handler) AdminDeleteComment(w http.ResponseWriter, r *http.Request) {
	actor, err := authz.GetActor(r.Context())
	if err != nil || !strings.EqualFold(actor.Role, "ADMIN") {
		httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "Admin privileges required")
		return
	}
	id, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid comment UUID")
		return
	}
	if err := h.repo.DeleteComment(r.Context(), id); err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete comment")
		return
	}
	if h.audit != nil {
		h.audit.Log(audit.CreateLogInput{
			ActorID: &actor.ID, ActorEmail: actor.Email, ActorRole: actor.Role,
			Action: "COMMENT_DELETE", EntityType: "SYSTEM", EntityID: id.String(),
			Description: "Deleted comment " + id.String(), IPAddress: r.RemoteAddr, Status: "SUCCESS",
		})
	}
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}
