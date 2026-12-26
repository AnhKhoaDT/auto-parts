package community

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"
	"time"

	slugpkg "autoparts-backend/internal/platform/slug"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrPostNotFound = errors.New("post not found")

// Repository manages PostgreSQL persistence for community posts and comments.
type Repository struct {
	pool *pgxpool.Pool
}

// NewRepository creates a community repository.
func NewRepository(pool *pgxpool.Pool) *Repository {
	return &Repository{pool: pool}
}

// ListPosts returns paginated posts optionally restricted to published-only for storefront.
func (r *Repository) ListPosts(ctx context.Context, publishedOnly bool, category, search string, page, limit int, visitorKey string) (*PaginatedPosts, error) {
	if page < 1 {
		page = 1
	}
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	offset := (page - 1) * limit

	var (
		total             int
		items             = make([]Post, 0)
		countErr, listErr error
		wg                sync.WaitGroup
	)
	wg.Add(2)

	go func() {
		defer wg.Done()
		countQuery := `
			SELECT COUNT(*)
			FROM community_posts p
			WHERE ($1 = FALSE OR p.is_published = TRUE)
			  AND ($2 = '' OR p.category = $2)
			  AND ($3 = '' OR p.title ILIKE '%' || $3 || '%' OR p.excerpt ILIKE '%' || $3 || '%')
		`
		if err := r.pool.QueryRow(ctx, countQuery, publishedOnly, category, search).Scan(&total); err != nil {
			countErr = fmt.Errorf("count posts: %w", err)
		}
	}()

	go func() {
		defer wg.Done()
		query := `
			SELECT p.id, p.title, p.slug, p.excerpt, p.content, p.category, p.cover_image_url, p.video_url,
			       p.recommended_product_ids, p.author_name, p.views_count, p.likes_count,
			       CASE WHEN $6 <> '' THEN EXISTS(SELECT 1 FROM community_post_likes l WHERE l.post_id = p.id AND l.visitor_key = $6) ELSE FALSE END AS liked_by_me,
			       (SELECT COUNT(*) FROM post_comments c WHERE c.post_id = p.id AND ($1 = FALSE OR c.is_hidden = FALSE)) AS comment_count,
			       p.is_published, p.created_at, p.updated_at
			FROM community_posts p
			WHERE ($1 = FALSE OR p.is_published = TRUE)
			  AND ($2 = '' OR p.category = $2)
			  AND ($3 = '' OR p.title ILIKE '%' || $3 || '%' OR p.excerpt ILIKE '%' || $3 || '%')
			ORDER BY p.created_at DESC
			LIMIT $4 OFFSET $5
		`
		rows, err := r.pool.Query(ctx, query, publishedOnly, category, search, limit, offset, visitorKey)
		if err != nil {
			listErr = fmt.Errorf("list posts: %w", err)
			return
		}
		defer rows.Close()

		for rows.Next() {
			var p Post
			if err := rows.Scan(
				&p.ID, &p.Title, &p.Slug, &p.Excerpt, &p.Content, &p.Category, &p.CoverImageURL, &p.VideoURL,
				&p.RecommendedProductIDs, &p.AuthorName, &p.ViewsCount, &p.LikesCount, &p.LikedByMe, &p.CommentCount,
				&p.IsPublished, &p.CreatedAt, &p.UpdatedAt,
			); err != nil {
				listErr = fmt.Errorf("scan post: %w", err)
				return
			}
			if p.RecommendedProductIDs == nil {
				p.RecommendedProductIDs = []uuid.UUID{}
			}
			items = append(items, p)
		}
	}()

	wg.Wait()
	if countErr != nil {
		return nil, countErr
	}
	if listErr != nil {
		return nil, listErr
	}

	totalPages := (total + limit - 1) / limit
	if totalPages < 1 {
		totalPages = 1
	}
	return &PaginatedPosts{
		Items:      items,
		Total:      total,
		Page:       page,
		Limit:      limit,
		TotalPages: totalPages,
	}, nil
}

// GetPostBySlug retrieves a published post with tagged products and visible comments.
func (r *Repository) GetPostBySlug(ctx context.Context, slug, visitorKey string) (*PostDetail, error) {
	query := `
		SELECT p.id, p.title, p.slug, p.excerpt, p.content, p.category, p.cover_image_url, p.video_url,
		       p.recommended_product_ids, p.author_name, p.views_count, p.likes_count,
		       CASE WHEN $2 <> '' THEN EXISTS(SELECT 1 FROM community_post_likes l WHERE l.post_id = p.id AND l.visitor_key = $2) ELSE FALSE END AS liked_by_me,
		       p.is_published, p.created_at, p.updated_at
		FROM community_posts p
		WHERE p.slug = $1 AND p.is_published = TRUE
	`
	var p Post
	err := r.pool.QueryRow(ctx, query, slug, visitorKey).Scan(
		&p.ID, &p.Title, &p.Slug, &p.Excerpt, &p.Content, &p.Category, &p.CoverImageURL, &p.VideoURL,
		&p.RecommendedProductIDs, &p.AuthorName, &p.ViewsCount, &p.LikesCount, &p.LikedByMe,
		&p.IsPublished, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrPostNotFound
		}
		return nil, fmt.Errorf("get post by slug: %w", err)
	}
	if p.RecommendedProductIDs == nil {
		p.RecommendedProductIDs = []uuid.UUID{}
	}

	// Increment view counter asynchronously so it does not add a DB round-trip to response time.
	go func(postID uuid.UUID) {
		bgCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_, _ = r.pool.Exec(bgCtx, `UPDATE community_posts SET views_count = views_count + 1 WHERE id = $1`, postID)
	}(p.ID)
	p.ViewsCount++

	var (
		recProducts = make([]RecommendedProduct, 0)
		comments    []Comment
		wg          sync.WaitGroup
	)
	wg.Add(2)

	go func() {
		defer wg.Done()
		if len(p.RecommendedProductIDs) == 0 {
			return
		}
		pQuery := `
			SELECT id, name, slug, oem_number, retail_price, image_url
			FROM products
			WHERE id = ANY($1) AND moderation_status = 'APPROVED' AND is_active = TRUE AND EXISTS (SELECT 1 FROM sellers s WHERE s.id = products.seller_id AND (s.approval_status = 'APPROVED' OR s.is_platform_owned))
		`
		if pRows, err := r.pool.Query(ctx, pQuery, p.RecommendedProductIDs); err == nil {
			defer pRows.Close()
			for pRows.Next() {
				var rp RecommendedProduct
				if err := pRows.Scan(&rp.ID, &rp.Name, &rp.Slug, &rp.OEMNumber, &rp.RetailPrice, &rp.ImageURL); err == nil {
					recProducts = append(recProducts, rp)
				}
			}
		}
	}()

	go func() {
		defer wg.Done()
		c, err := r.ListComments(ctx, p.ID, true, visitorKey)
		if err != nil {
			comments = []Comment{}
			return
		}
		comments = c
	}()

	wg.Wait()
	p.CommentCount = len(comments)
	p.ImageURLs = r.PostImages(ctx, p.ID)

	return &PostDetail{
		Post:                p,
		RecommendedProducts: recProducts,
		Comments:            comments,
	}, nil
}

// ToggleLikePost toggles a like for a visitor on a post and returns updated count and state.
func (r *Repository) ToggleLikePost(ctx context.Context, slug, visitorKey string, userID *uuid.UUID) (int, bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, false, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var postID uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT id FROM community_posts WHERE slug = $1 AND is_published = TRUE`, slug).Scan(&postID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, false, ErrPostNotFound
		}
		return 0, false, fmt.Errorf("find post: %w", err)
	}

	tag, err := tx.Exec(ctx, `DELETE FROM community_post_likes WHERE post_id = $1 AND visitor_key = $2`, postID, visitorKey)
	if err != nil {
		return 0, false, fmt.Errorf("delete like: %w", err)
	}

	liked := false
	var likes int
	if tag.RowsAffected() > 0 {
		err = tx.QueryRow(ctx, `UPDATE community_posts SET likes_count = GREATEST(0, likes_count - 1) WHERE id = $1 RETURNING likes_count`, postID).Scan(&likes)
	} else {
		if _, err = tx.Exec(ctx, `INSERT INTO community_post_likes (post_id, visitor_key, user_id) VALUES ($1, $2, $3)`, postID, visitorKey, userID); err != nil {
			return 0, false, fmt.Errorf("insert like: %w", err)
		}
		liked = true
		err = tx.QueryRow(ctx, `UPDATE community_posts SET likes_count = likes_count + 1 WHERE id = $1 RETURNING likes_count`, postID).Scan(&likes)
	}
	if err != nil {
		return 0, false, fmt.Errorf("update likes_count: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, false, fmt.Errorf("commit like tx: %w", err)
	}
	return likes, liked, nil
}

// GetAdminPostDetail returns full post content, tagged products, all comments, and likers list.
func (r *Repository) GetAdminPostDetail(ctx context.Context, postID uuid.UUID) (*AdminPostDetail, error) {
	query := `
		SELECT p.id, p.title, p.slug, p.excerpt, p.content, p.category, p.cover_image_url, p.video_url,
		       p.recommended_product_ids, p.author_name, p.views_count, p.likes_count,
		       p.is_published, p.created_at, p.updated_at
		FROM community_posts p
		WHERE p.id = $1
	`
	var p Post
	err := r.pool.QueryRow(ctx, query, postID).Scan(
		&p.ID, &p.Title, &p.Slug, &p.Excerpt, &p.Content, &p.Category, &p.CoverImageURL, &p.VideoURL,
		&p.RecommendedProductIDs, &p.AuthorName, &p.ViewsCount, &p.LikesCount,
		&p.IsPublished, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrPostNotFound
		}
		return nil, fmt.Errorf("get admin post detail: %w", err)
	}
	if p.RecommendedProductIDs == nil {
		p.RecommendedProductIDs = []uuid.UUID{}
	}

	var (
		recProducts = make([]RecommendedProduct, 0)
		comments    = make([]Comment, 0)
		likes       = make([]PostLike, 0)
		wg          sync.WaitGroup
	)
	wg.Add(3)

	go func() {
		defer wg.Done()
		if len(p.RecommendedProductIDs) == 0 {
			return
		}
		pQuery := `
			SELECT id, name, slug, oem_number, retail_price, image_url
			FROM products
			WHERE id = ANY($1) AND moderation_status = 'APPROVED'
		`
		if pRows, err := r.pool.Query(ctx, pQuery, p.RecommendedProductIDs); err == nil {
			defer pRows.Close()
			for pRows.Next() {
				var rp RecommendedProduct
				if err := pRows.Scan(&rp.ID, &rp.Name, &rp.Slug, &rp.OEMNumber, &rp.RetailPrice, &rp.ImageURL); err == nil {
					recProducts = append(recProducts, rp)
				}
			}
		}
	}()

	go func() {
		defer wg.Done()
		if c, err := r.ListComments(ctx, p.ID, false, ""); err == nil {
			comments = c
		}
	}()

	go func() {
		defer wg.Done()
		lQuery := `
			SELECT l.id, l.user_id,
			       COALESCE(NULLIF(TRIM(u.full_name), ''), u.email, ''),
			       COALESCE(u.email, ''),
			       COALESCE(u.role, ''),
			       (l.user_id IS NULL) AS is_guest,
			       l.created_at
			FROM community_post_likes l
			LEFT JOIN users u ON l.user_id = u.id
			WHERE l.post_id = $1
			ORDER BY l.created_at DESC
		`
		lRows, err := r.pool.Query(ctx, lQuery, p.ID)
		if err != nil {
			slog.Warn("failed to load post likes", "post_id", p.ID, "error", err)
			return
		}
		defer lRows.Close()
		for lRows.Next() {
			var item PostLike
			if err := lRows.Scan(&item.ID, &item.UserID, &item.UserName, &item.UserEmail, &item.UserRole, &item.IsGuest, &item.CreatedAt); err != nil {
				slog.Warn("failed to scan post like", "post_id", p.ID, "error", err)
				continue
			}
			likes = append(likes, item)
		}
	}()

	wg.Wait()
	p.CommentCount = len(comments)
	p.ImageURLs = r.PostImages(ctx, p.ID)

	return &AdminPostDetail{
		Post:                p,
		RecommendedProducts: recProducts,
		Comments:            comments,
		Likes:               likes,
	}, nil
}

// GetUserDisplayName returns the user's full name or email fallback for comments.
func (r *Repository) GetUserDisplayName(ctx context.Context, userID uuid.UUID) string {
	var name string
	err := r.pool.QueryRow(ctx, `
		SELECT COALESCE(NULLIF(TRIM(full_name), ''), email)
		FROM users WHERE id = $1
	`, userID).Scan(&name)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(name)
}

// ListComments returns comments for a post (optionally filtering out hidden ones).
func (r *Repository) ListComments(ctx context.Context, postID uuid.UUID, visibleOnly bool, visitorKey string) ([]Comment, error) {
	query := `
		SELECT c.id, c.post_id, c.parent_id, c.user_id, c.author_name, c.author_role, c.content,
		       c.likes_count,
		       CASE WHEN $3 <> '' THEN EXISTS(SELECT 1 FROM community_comment_likes cl WHERE cl.comment_id = c.id AND cl.visitor_key = $3) ELSE FALSE END AS liked_by_me,
		       c.is_hidden, c.created_at, c.image_urls
		FROM post_comments c
		WHERE c.post_id = $1 AND ($2 = FALSE OR c.is_hidden = FALSE)
		ORDER BY c.created_at ASC
	`
	rows, err := r.pool.Query(ctx, query, postID, visibleOnly, visitorKey)
	if err != nil {
		return nil, fmt.Errorf("list comments: %w", err)
	}
	defer rows.Close()

	list := make([]Comment, 0)
	for rows.Next() {
		var c Comment
		if err := rows.Scan(&c.ID, &c.PostID, &c.ParentID, &c.UserID, &c.AuthorName, &c.AuthorRole, &c.Content, &c.LikesCount, &c.LikedByMe, &c.IsHidden, &c.CreatedAt, &c.ImageURLs); err != nil {
			return nil, fmt.Errorf("scan comment: %w", err)
		}
		list = append(list, c)
	}
	return list, nil
}

// CreateComment inserts a new user/technician comment (or reply) on a post identified by slug.
func (r *Repository) CreateComment(ctx context.Context, slug string, userID uuid.UUID, authorName, authorRole, content string, parentID *uuid.UUID, imageURLs []string) (*Comment, error) {
	if imageURLs == nil {
		imageURLs = []string{}
	}
	var postID uuid.UUID
	if err := r.pool.QueryRow(ctx, `SELECT id FROM community_posts WHERE slug = $1 AND is_published = TRUE`, slug).Scan(&postID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrPostNotFound
		}
		return nil, err
	}

	if parentID != nil {
		var validParent uuid.UUID
		if err := r.pool.QueryRow(ctx, `SELECT id FROM post_comments WHERE id = $1 AND post_id = $2`, *parentID, postID).Scan(&validParent); err != nil {
			parentID = nil
		}
	}

	query := `
		INSERT INTO post_comments (post_id, parent_id, user_id, author_name, author_role, content, image_urls)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, post_id, parent_id, user_id, author_name, author_role, content, likes_count, is_hidden, created_at, image_urls
	`
	var c Comment
	err := r.pool.QueryRow(ctx, query, postID, parentID, userID, authorName, authorRole, content, imageURLs).Scan(
		&c.ID, &c.PostID, &c.ParentID, &c.UserID, &c.AuthorName, &c.AuthorRole, &c.Content, &c.LikesCount, &c.IsHidden, &c.CreatedAt, &c.ImageURLs,
	)
	if err != nil {
		return nil, fmt.Errorf("insert comment: %w", err)
	}
	return &c, nil
}

// ToggleLikeComment toggles a like on a comment for a visitor and returns updated count and state.
func (r *Repository) ToggleLikeComment(ctx context.Context, commentID uuid.UUID, visitorKey string, userID *uuid.UUID) (int, bool, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return 0, false, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var exists uuid.UUID
	if err := tx.QueryRow(ctx, `SELECT id FROM post_comments WHERE id = $1`, commentID).Scan(&exists); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return 0, false, ErrPostNotFound
		}
		return 0, false, err
	}

	tag, err := tx.Exec(ctx, `DELETE FROM community_comment_likes WHERE comment_id = $1 AND visitor_key = $2`, commentID, visitorKey)
	if err != nil {
		return 0, false, err
	}

	liked := false
	var likes int
	if tag.RowsAffected() > 0 {
		err = tx.QueryRow(ctx, `UPDATE post_comments SET likes_count = GREATEST(0, likes_count - 1) WHERE id = $1 RETURNING likes_count`, commentID).Scan(&likes)
	} else {
		if _, err = tx.Exec(ctx, `INSERT INTO community_comment_likes (comment_id, visitor_key, user_id) VALUES ($1, $2, $3)`, commentID, visitorKey, userID); err != nil {
			return 0, false, err
		}
		liked = true
		err = tx.QueryRow(ctx, `UPDATE post_comments SET likes_count = likes_count + 1 WHERE id = $1 RETURNING likes_count`, commentID).Scan(&likes)
	}
	if err != nil {
		return 0, false, err
	}
	if err := tx.Commit(ctx); err != nil {
		return 0, false, err
	}
	return likes, liked, nil
}

// CreatePost inserts a new editorial article.
func (r *Repository) CreatePost(ctx context.Context, in UpsertPostInput) (*Post, error) {
	slug := strings.TrimSpace(in.Slug)
	if slug == "" {
		slug = r.uniqueSlug(ctx, slugpkg.Make(in.Title))
	}
	if in.Category == "" {
		in.Category = "KY_THUAT"
	}
	if in.AuthorName == "" {
		in.AuthorName = "Kỹ Thuật Viên KV"
	}
	if in.RecommendedProductIDs == nil {
		in.RecommendedProductIDs = []uuid.UUID{}
	}

	query := `
		INSERT INTO community_posts (
			title, slug, excerpt, content, category, cover_image_url, video_url,
			recommended_product_ids, author_name, is_published
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id, title, slug, excerpt, content, category, cover_image_url, video_url,
		          recommended_product_ids, author_name, views_count, likes_count, is_published, created_at, updated_at
	`
	var p Post
	err := r.pool.QueryRow(ctx, query,
		in.Title, slug, in.Excerpt, in.Content, in.Category, in.CoverImageURL, in.VideoURL,
		in.RecommendedProductIDs, in.AuthorName, in.IsPublished,
	).Scan(
		&p.ID, &p.Title, &p.Slug, &p.Excerpt, &p.Content, &p.Category, &p.CoverImageURL, &p.VideoURL,
		&p.RecommendedProductIDs, &p.AuthorName, &p.ViewsCount, &p.LikesCount, &p.IsPublished, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("insert post: %w", err)
	}
	return &p, nil
}

// UpdatePost updates an existing article.
func (r *Repository) UpdatePost(ctx context.Context, id uuid.UUID, in UpsertPostInput) (*Post, error) {
	if in.RecommendedProductIDs == nil {
		in.RecommendedProductIDs = []uuid.UUID{}
	}
	query := `
		UPDATE community_posts SET
			title = $2,
			slug = COALESCE(NULLIF($3, ''), slug),
			excerpt = $4,
			content = $5,
			category = $6,
			cover_image_url = $7,
			video_url = $8,
			recommended_product_ids = $9,
			author_name = COALESCE(NULLIF($10, ''), author_name),
			is_published = $11,
			updated_at = NOW()
		WHERE id = $1
		RETURNING id, title, slug, excerpt, content, category, cover_image_url, video_url,
		          recommended_product_ids, author_name, views_count, likes_count, is_published, created_at, updated_at
	`
	var p Post
	err := r.pool.QueryRow(ctx, query,
		id, in.Title, in.Slug, in.Excerpt, in.Content, in.Category, in.CoverImageURL, in.VideoURL,
		in.RecommendedProductIDs, in.AuthorName, in.IsPublished,
	).Scan(
		&p.ID, &p.Title, &p.Slug, &p.Excerpt, &p.Content, &p.Category, &p.CoverImageURL, &p.VideoURL,
		&p.RecommendedProductIDs, &p.AuthorName, &p.ViewsCount, &p.LikesCount, &p.IsPublished, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("update post: %w", err)
	}
	return &p, nil
}

// DeletePost removes an article and cascades its comments.
func (r *Repository) DeletePost(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM community_posts WHERE id = $1`, id)
	return err
}

// ToggleCommentHidden toggles moderation visibility of a comment.
func (r *Repository) ToggleCommentHidden(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `UPDATE post_comments SET is_hidden = NOT is_hidden WHERE id = $1`, id)
	return err
}

// DeleteComment permanently deletes a comment.
func (r *Repository) DeleteComment(ctx context.Context, id uuid.UUID) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM post_comments WHERE id = $1`, id)
	return err
}

// uniqueSlug appends a numeric suffix until no post uses the slug.
func (r *Repository) uniqueSlug(ctx context.Context, base string) string {
	if base == "" {
		base = "bai-viet"
	}
	candidate := base
	for n := 2; n < 100; n++ {
		var exists bool
		if err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM community_posts WHERE slug = $1)`, candidate).Scan(&exists); err != nil || !exists {
			return candidate
		}
		candidate = fmt.Sprintf("%s-%d", base, n)
	}
	return fmt.Sprintf("%s-%d", base, time.Now().Unix())
}
