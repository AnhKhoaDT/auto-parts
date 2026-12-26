package aisearch

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	platformredis "autoparts-backend/internal/platform/redis"

	"github.com/google/uuid"
)

const catalogCacheKey = "aisearch:catalog:v1"

// Store defines DB access required by Service.
type Store interface {
	LoadCatalogDTOs(ctx context.Context) ([]CatalogItemDTO, error)
	GetProductsByIDs(ctx context.Context, ids []uuid.UUID) ([]ResultProduct, error)
	FallbackKeywordSearch(ctx context.Context, query string, limit int) ([]ResultProduct, error)
	LogSearch(ctx context.Context, entry SearchLog) error
}

// Service orchestrates Hybrid AI Smart Search with Redis catalog cache and DB fallback.
type Service struct {
	enabled func(context.Context) bool
	store   Store
	llm     LLMClient
	redis   *platformredis.Client
	budget  *BudgetGuard
}

// NewService constructs an aisearch Service.
func NewService(enabled func(context.Context) bool, store Store, llm LLMClient, r *platformredis.Client, dailyBudgetUSD float64) *Service {
	return &Service{
		enabled: enabled,
		store:   store,
		llm:     llm,
		redis:   r,
		budget:  NewBudgetGuard(r, dailyBudgetUSD),
	}
}

func (s *Service) Search(ctx context.Context, req SearchRequest, userID *uuid.UUID, subjectKey, ipHash string) (*SearchResponse, error) {
	query := strings.TrimSpace(req.Query)
	if query == "" {
		return &SearchResponse{Mode: "fallback", Products: []ResultProduct{}}, nil
	}

	if !s.enabled(ctx) || s.llm == nil {
		return s.fallback(ctx, query, "ERR_AI_DISABLED")
	}

	if ok, reason := s.budget.Allow(ctx, subjectKey, userID != nil); !ok {
		return s.fallback(ctx, query, reason)
	}

	catalogItems, err := s.loadCachedCatalog(ctx)
	if err != nil {
		return s.fallback(ctx, query, "ERR_AI_UNAVAILABLE")
	}

	allowed := make(map[uuid.UUID]struct{}, len(catalogItems))
	for _, it := range catalogItems {
		allowed[it.ID] = struct{}{}
	}
	catalogJSON, err := json.Marshal(catalogItems)
	if err != nil {
		return s.fallback(ctx, query, "ERR_AI_UNAVAILABLE")
	}

	start := time.Now()
	rec, usage, err := s.llm.Recommend(ctx, BuildSafePrompt(withVehicle(query, req.Vehicle), catalogJSON))
	latency := int(time.Since(start).Milliseconds())
	if err != nil || rec == nil {
		return s.fallback(ctx, query, "ERR_AI_UNAVAILABLE")
	}

	s.budget.RecordSpend(ctx, usage.CostUSD)
	validIDs := FilterValidProductIDs(rec.RecommendedIDs, allowed)
	products, err := s.store.GetProductsByIDs(ctx, validIDs)
	if err != nil {
		return s.fallback(ctx, query, "ERR_AI_UNAVAILABLE")
	}

	_ = s.store.LogSearch(ctx, SearchLog{
		UserID:             userID,
		IPHash:             ipHash,
		Query:              query,
		SelectedProductIDs: validIDs,
		Model:              s.llm.ModelName(),
		PromptTokens:       usage.PromptTokens,
		CachedTokens:       usage.CachedTokens,
		OutputTokens:       usage.OutputTokens,
		CostUSD:            usage.CostUSD,
		LatencyMS:          latency,
	})

	return &SearchResponse{
		Mode:              "ai",
		Summary:           rec.Summary,
		NeedClarification: rec.NeedClarification,
		Caveat:            rec.Caveat,
		Products:          products,
	}, nil
}

// withVehicle goes first so the prompt length cap never cuts the car off.
func withVehicle(query, vehicle string) string {
	if vehicle = strings.TrimSpace(vehicle); vehicle == "" {
		return query
	}
	return "Xe của khách: " + vehicle + ". " + query
}

func (s *Service) fallback(ctx context.Context, query, notice string) (*SearchResponse, error) {
	items, err := s.store.FallbackKeywordSearch(ctx, query, 8)
	if err != nil {
		return nil, err
	}
	return &SearchResponse{
		Mode:     "fallback",
		Notice:   notice,
		Products: items,
	}, nil
}

func (s *Service) loadCachedCatalog(ctx context.Context) ([]CatalogItemDTO, error) {
	if s.redis != nil {
		var cached []CatalogItemDTO
		if ok, err := s.redis.GetJSON(ctx, catalogCacheKey, &cached); err == nil && ok {
			return cached, nil
		}
	}
	items, err := s.store.LoadCatalogDTOs(ctx)
	if err != nil {
		return nil, err
	}
	if s.redis != nil {
		_ = s.redis.SetJSON(ctx, catalogCacheKey, items, 10*time.Minute)
	}
	return items, nil
}
