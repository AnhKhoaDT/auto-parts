package community

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/httpx"
	slugpkg "autoparts-backend/internal/platform/slug"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

const (
	maxPostImages    = 6
	maxCommentImages = 4
)

var memberCategories = map[string]bool{"KY_THUAT": true, "BAO_DUONG": true, "XE_DIEN": true, "KHUYEN_MAI": true}

// MemberPostInput is what a customer or a shop may set; everything else is decided by the server.
type MemberPostInput struct {
	Title      string      `json:"title"`
	Content    string      `json:"content"`
	Category   string      `json:"category"`
	ImageURLs  []string    `json:"imageUrls"`
	ProductIDs []uuid.UUID `json:"productIds"`
}

// SetImagePrefixes limits pictures to files this API stored; none disables pictures.
func (h *Handler) SetImagePrefixes(prefixes ...string) { h.imagePrefixes = prefixes }

func (h *Handler) validImages(urls []string, max int) bool {
	if len(urls) > max {
		return false
	}
	for _, url := range urls {
		ok := false
		for _, p := range h.imagePrefixes {
			ok = ok || strings.HasPrefix(url, p)
		}
		if !ok || len(url) > 500 {
			return false
		}
	}
	return true
}

func (h *Handler) validPost(in *MemberPostInput) bool {
	in.Title, in.Content = strings.TrimSpace(in.Title), strings.TrimSpace(in.Content)
	title, body := utf8.RuneCountInString(in.Title), utf8.RuneCountInString(in.Content)
	return title >= 5 && title <= 200 && body >= 10 && body <= 5000 &&
		memberCategories[in.Category] && h.validImages(in.ImageURLs, maxPostImages) && len(in.ProductIDs) <= 8
}

// RegisterMemberRoutes mounts posting for signed-in customers.
func (h *Handler) RegisterMemberRoutes(r chi.Router, authMiddleware func(http.Handler) http.Handler, upload http.HandlerFunc) {
	r.Group(func(member chi.Router) {
		member.Use(authMiddleware)
		member.With(h.whenForumOpen, httpx.RateLimit(10, time.Minute)).Post("/posts/upload", upload)
		member.With(h.whenForumOpen).Get("/posts/mine", h.ListMine)
		member.With(h.whenForumOpen, httpx.RateLimit(3, time.Minute), httpx.RateLimit(20, time.Hour)).Post("/posts", h.CreateMine)
		member.Delete("/posts/mine/{id}", h.DeleteMine)
	})
}

// RegisterSellerRoutes mounts posting as the signed-in shop.
func (h *Handler) RegisterSellerRoutes(r chi.Router) {
	r.With(h.whenForumOpen).Get("/posts", h.ListMine)
	r.With(h.whenForumOpen, httpx.RateLimit(3, time.Minute), httpx.RateLimit(20, time.Hour)).Post("/posts", h.CreateMine)
	r.Delete("/posts/{id}", h.DeleteMine)
}

// owner is the shop on Seller Center requests, the signed-in user otherwise.
func owner(ctx context.Context) (userID uuid.UUID, shopID *uuid.UUID, err error) {
	actor, err := authz.GetActor(ctx)
	if err != nil {
		return uuid.Nil, nil, err
	}
	if id, shopErr := authz.GetSellerID(ctx); shopErr == nil {
		shopID = &id
	}
	return actor.ID, shopID, nil
}

// CreateMine publishes a member or shop article; admin moderates afterwards.
func (h *Handler) CreateMine(w http.ResponseWriter, r *http.Request) {
	userID, shopID, err := owner(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	var in MemberPostInput
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64<<10)).Decode(&in); err != nil || !h.validPost(&in) {
		httpx.Error(w, http.StatusBadRequest, "ERR_INVALID_POST", "Check the title, content and images")
		return
	}
	slug, err := h.repo.CreateMemberPost(r.Context(), userID, shopID, in)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to publish the article")
		return
	}
	h.audit.Record(r, "POST_CREATE", "POST", slug)
	httpx.JSON(w, http.StatusCreated, map[string]string{"slug": slug})
}

// ListMine returns the caller's own articles, or the shop's.
func (h *Handler) ListMine(w http.ResponseWriter, r *http.Request) {
	userID, shopID, err := owner(r.Context())
	if err != nil {
		httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "Authentication required")
		return
	}
	items, err := h.repo.ListMemberPosts(r.Context(), userID, shopID)
	if err != nil {
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to load articles")
		return
	}
	httpx.JSON(w, http.StatusOK, map[string]any{"items": items})
}

// DeleteMine removes an article only for its author.
func (h *Handler) DeleteMine(w http.ResponseWriter, r *http.Request) {
	userID, shopID, err := owner(r.Context())
	id, idErr := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil || idErr != nil {
		httpx.Error(w, http.StatusBadRequest, "INVALID_ID", "Invalid request")
		return
	}
	if err := h.repo.DeleteMemberPost(r.Context(), id, userID, shopID); err != nil {
		if errors.Is(err, ErrPostNotFound) {
			httpx.Error(w, http.StatusNotFound, "POST_NOT_FOUND", "Article not found")
			return
		}
		httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to delete the article")
		return
	}
	h.audit.Record(r, "POST_DELETE", "POST", id.String())
	httpx.JSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// CreateMemberPost stores the article; a shop may only tag its own products.
func (r *Repository) CreateMemberPost(ctx context.Context, userID uuid.UUID, shopID *uuid.UUID, in MemberPostInput) (string, error) {
	excerpt := []rune(strings.Join(strings.Fields(in.Content), " "))
	if len(excerpt) > 180 {
		excerpt = append(excerpt[:180], '…')
	}
	var cover *string
	images := []string{}
	if len(in.ImageURLs) > 0 {
		cover, images = &in.ImageURLs[0], append(images, in.ImageURLs[1:]...)
	}
	products := in.ProductIDs
	if products == nil || shopID == nil {
		products = []uuid.UUID{}
	}
	slug := r.uniqueSlug(ctx, slugpkg.Make(in.Title))
	_, err := r.pool.Exec(ctx, `
		INSERT INTO community_posts (title, slug, excerpt, content, category, cover_image_url, image_urls,
			author_user_id, seller_id, recommended_product_ids, author_name, is_published)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9,
			ARRAY(SELECT id FROM products WHERE id = ANY($10) AND seller_id = $9),
			COALESCE(
				(SELECT shop_name FROM sellers WHERE id = $9),
				(SELECT COALESCE(NULLIF(TRIM(full_name), ''), split_part(email, '@', 1)) FROM users WHERE id = $8)
			), TRUE)`,
		in.Title, slug, string(excerpt), in.Content, in.Category, cover, images, userID, shopID, products)
	if err != nil {
		return "", fmt.Errorf("insert member post: %w", err)
	}
	return slug, nil
}

const ownedPost = `(($2::uuid IS NOT NULL AND seller_id = $2) OR ($2::uuid IS NULL AND seller_id IS NULL AND author_user_id = $1))`

// ListMemberPosts returns the newest articles of one author.
func (r *Repository) ListMemberPosts(ctx context.Context, userID uuid.UUID, shopID *uuid.UUID) ([]Post, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, title, slug, excerpt, category, cover_image_url, views_count, likes_count, is_published, created_at
		FROM community_posts WHERE `+ownedPost+` ORDER BY created_at DESC LIMIT 100`, userID, shopID)
	if err != nil {
		return nil, fmt.Errorf("list member posts: %w", err)
	}
	defer rows.Close()
	items := []Post{}
	for rows.Next() {
		var p Post
		if err := rows.Scan(&p.ID, &p.Title, &p.Slug, &p.Excerpt, &p.Category, &p.CoverImageURL, &p.ViewsCount, &p.LikesCount, &p.IsPublished, &p.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan member post: %w", err)
		}
		items = append(items, p)
	}
	return items, rows.Err()
}

// DeleteMemberPost deletes only when the caller owns the article.
func (r *Repository) DeleteMemberPost(ctx context.Context, id, userID uuid.UUID, shopID *uuid.UUID) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM community_posts WHERE id = $3 AND `+ownedPost, userID, shopID, id)
	if err != nil {
		return fmt.Errorf("delete member post: %w", err)
	}
	if tag.RowsAffected() == 0 {
		return ErrPostNotFound
	}
	return nil
}

// PostImages returns the extra pictures shown under an article.
func (r *Repository) PostImages(ctx context.Context, id uuid.UUID) []string {
	images := []string{}
	if err := r.pool.QueryRow(ctx, `SELECT image_urls FROM community_posts WHERE id = $1`, id).Scan(&images); err != nil {
		return []string{}
	}
	return images
}
