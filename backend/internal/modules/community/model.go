package community

import (
	"time"

	"github.com/google/uuid"
)

// Post represents an editorial technical or marketing article managed by admins.
type Post struct {
	ID                    uuid.UUID   `json:"id"`
	Title                 string      `json:"title"`
	Slug                  string      `json:"slug"`
	Excerpt               string      `json:"excerpt"`
	Content               string      `json:"content"`
	Category              string      `json:"category"`
	CoverImageURL         *string     `json:"coverImageUrl,omitempty"`
	VideoURL              *string     `json:"videoUrl,omitempty"`
	RecommendedProductIDs []uuid.UUID `json:"recommendedProductIds"`
	AuthorName            string      `json:"authorName"`
	ViewsCount            int         `json:"viewsCount"`
	LikesCount            int         `json:"likesCount"`
	LikedByMe             bool        `json:"likedByMe"`
	CommentCount          int         `json:"commentCount"`
	ImageURLs             []string    `json:"imageUrls,omitempty"`
	IsPublished           bool        `json:"isPublished"`
	CreatedAt             time.Time   `json:"createdAt"`
	UpdatedAt             time.Time   `json:"updatedAt"`
}

// RecommendedProduct summarizes a spare part tagged inside a community article.
type RecommendedProduct struct {
	ID          uuid.UUID `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	OEMNumber   string    `json:"oem_number"`
	RetailPrice int64     `json:"retail_price"`
	ImageURL    *string   `json:"image_url,omitempty"`
}

// Comment represents a user or technician reply on an article.
type Comment struct {
	ID         uuid.UUID  `json:"id"`
	PostID     uuid.UUID  `json:"postId"`
	ParentID   *uuid.UUID `json:"parentId,omitempty"`
	UserID     *uuid.UUID `json:"userId,omitempty"`
	AuthorName string     `json:"authorName"`
	AuthorRole string     `json:"authorRole"`
	Content    string     `json:"content"`
	ImageURLs  []string   `json:"imageUrls"`
	LikesCount int        `json:"likesCount"`
	LikedByMe  bool       `json:"likedByMe"`
	IsHidden   bool       `json:"isHidden"`
	CreatedAt  time.Time  `json:"createdAt"`
}

// PostDetail bundles an article with its tagged products and public comments.
type PostDetail struct {
	Post                Post                 `json:"post"`
	RecommendedProducts []RecommendedProduct `json:"recommendedProducts"`
	Comments            []Comment            `json:"comments"`
}

// PostLike records who liked an article (authenticated user or anonymous guest).
type PostLike struct {
	ID        uuid.UUID  `json:"id"`
	UserID    *uuid.UUID `json:"userId,omitempty"`
	UserName  string     `json:"userName"`
	UserEmail string     `json:"userEmail"`
	UserRole  string     `json:"userRole"`
	IsGuest   bool       `json:"isGuest"`
	CreatedAt time.Time  `json:"createdAt"`
}

// AdminPostDetail bundles full article preview, tagged products, likes, and all comments for admin.
type AdminPostDetail struct {
	Post                Post                 `json:"post"`
	RecommendedProducts []RecommendedProduct `json:"recommendedProducts"`
	Comments            []Comment            `json:"comments"`
	Likes               []PostLike           `json:"likes"`
}

// PaginatedPosts wraps paginated article results.
type PaginatedPosts struct {
	Items      []Post `json:"items"`
	Total      int    `json:"total"`
	Page       int    `json:"page"`
	Limit      int    `json:"limit"`
	TotalPages int    `json:"totalPages"`
}

// UpsertPostInput defines payload for creating or updating an article.
type UpsertPostInput struct {
	Title                 string      `json:"title"`
	Slug                  string      `json:"slug"`
	Excerpt               string      `json:"excerpt"`
	Content               string      `json:"content"`
	Category              string      `json:"category"`
	CoverImageURL         *string     `json:"coverImageUrl,omitempty"`
	VideoURL              *string     `json:"videoUrl,omitempty"`
	RecommendedProductIDs []uuid.UUID `json:"recommendedProductIds"`
	AuthorName            string      `json:"authorName"`
	IsPublished           bool        `json:"isPublished"`
}

// CreateCommentInput defines user comment submission payload.
type CreateCommentInput struct {
	Content   string     `json:"content"`
	ImageURLs []string   `json:"imageUrls,omitempty"`
	ParentID  *uuid.UUID `json:"parentId,omitempty"`
}
