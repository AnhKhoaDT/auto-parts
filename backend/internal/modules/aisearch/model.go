package aisearch

import (
	"time"

	"github.com/google/uuid"
)

// CompatDTO summarizes verified or declared vehicle compatibility for LLM context.
type CompatDTO struct {
	Make       string `json:"make"`
	Model      string `json:"model"`
	YearFrom   int    `json:"year_from"`
	YearTo     int    `json:"year_to"`
	Position   string `json:"position"`
	Confidence string `json:"confidence"`
}

// CatalogItemDTO exposes only safe public fields to the LLM (never wholesale_price or debt).
type CatalogItemDTO struct {
	ID             uuid.UUID   `json:"id"`
	Name           string      `json:"name"`
	OEMNumber      string      `json:"oem_number"`
	Grade          string      `json:"grade"`
	RetailPrice    int64       `json:"retail_price"`
	AvailableStock int         `json:"available_stock"`
	CompatList     []CompatDTO `json:"compat_list,omitempty"`
}

// SearchRequest is the payload accepted by POST /api/v1/search/ai.
type SearchRequest struct {
	Query     string     `json:"query"`
	VehicleID *uuid.UUID `json:"vehicle_id,omitempty"`
}

// LLMRecommendation is the structured JSON contract returned by any LLM provider.
type LLMRecommendation struct {
	Summary           string   `json:"summary"`
	NeedClarification string   `json:"need_clarification"`
	RecommendedIDs    []string `json:"recommended_ids"`
	Caveat            string   `json:"caveat"`
}

// LLMUsage records token usage and estimated USD cost for budget tracking.
type LLMUsage struct {
	PromptTokens int
	CachedTokens int
	OutputTokens int
	CostUSD      float64
}

// ResultProduct carries authoritative product data freshly queried from PostgreSQL.
type ResultProduct struct {
	ID             uuid.UUID `json:"id"`
	Name           string    `json:"name"`
	Slug           string    `json:"slug"`
	OEMNumber      string    `json:"oem_number"`
	Grade          string    `json:"grade"`
	RetailPrice    int64     `json:"retail_price"`
	AvailableStock int       `json:"available_stock"`
	ImageURL       string    `json:"image_url"`
	SellerID       uuid.UUID `json:"seller_id"`
	SellerName     string    `json:"seller_name"`
	SellerSlug     string    `json:"seller_slug"`
	Confidence     string    `json:"confidence"`
}

// SearchResponse returns either AI-ranked results or DB fallback results.
type SearchResponse struct {
	Mode              string          `json:"mode"`
	Summary           string          `json:"summary"`
	NeedClarification string          `json:"need_clarification,omitempty"`
	Caveat            string          `json:"caveat,omitempty"`
	Notice            string          `json:"notice,omitempty"`
	Products          []ResultProduct `json:"products"`
}

// SearchLog records AI search usage for auditing and cost control.
type SearchLog struct {
	ID                 uuid.UUID
	UserID             *uuid.UUID
	IPHash             string
	Query              string
	SelectedProductIDs []uuid.UUID
	Model              string
	PromptTokens       int
	CachedTokens       int
	OutputTokens       int
	CostUSD            float64
	LatencyMS          int
	CreatedAt          time.Time
}
