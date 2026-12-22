package aisearch

import (
	"context"
	"fmt"
	"sync"
	"time"

	platformredis "autoparts-backend/internal/platform/redis"
)

const (
	defaultGuestDailyLimit = 5
	defaultUserDailyLimit  = 25
)

// BudgetGuard enforces per-user/IP daily quotas and global daily USD circuit breaker.
type BudgetGuard struct {
	redis       *platformredis.Client
	dailyBudget float64
	mu          sync.Mutex
	dayKey      string
	counts      map[string]int
	spentUSD    float64
}

// NewBudgetGuard constructs a BudgetGuard backed by Redis with in-memory fallback.
func NewBudgetGuard(r *platformredis.Client, dailyBudgetUSD float64) *BudgetGuard {
	return &BudgetGuard{
		redis:       r,
		dailyBudget: dailyBudgetUSD,
		counts:      make(map[string]int),
	}
}

// Allow checks whether subjectKey (guest IP hash or user ID) may run an AI search today.
func (b *BudgetGuard) Allow(ctx context.Context, subjectKey string, isAuthenticated bool) (bool, string) {
	today := time.Now().UTC().Format("2006-01-02")
	limit := defaultGuestDailyLimit
	if isAuthenticated {
		limit = defaultUserDailyLimit
	}

	if b.dailyBudget > 0 {
		if b.currentSpend(ctx, today) >= b.dailyBudget {
			return false, "ERR_AI_BUDGET_EXCEEDED"
		}
	}

	key := fmt.Sprintf("aisearch:quota:%s:%s", today, subjectKey)
	if b.redis != nil {
		count, err := b.redis.IncrWithTTL(ctx, key, 25*time.Hour)
		if err == nil {
			if int(count) > limit {
				return false, "ERR_AI_QUOTA_EXCEEDED"
			}
			return true, ""
		}
	}

	b.mu.Lock()
	defer b.mu.Unlock()
	if b.dayKey != today {
		b.dayKey = today
		b.counts = make(map[string]int)
		b.spentUSD = 0
	}
	b.counts[subjectKey]++
	if b.counts[subjectKey] > limit {
		return false, "ERR_AI_QUOTA_EXCEEDED"
	}
	return true, ""
}

// RecordSpend adds costUSD to the daily global circuit-breaker counter.
func (b *BudgetGuard) RecordSpend(ctx context.Context, costUSD float64) {
	if costUSD <= 0 {
		return
	}
	today := time.Now().UTC().Format("2006-01-02")
	if b.redis != nil {
		_, err := b.redis.IncrFloatWithTTL(ctx, "aisearch:spend:"+today, costUSD, 25*time.Hour)
		if err == nil {
			return
		}
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.dayKey != today {
		b.dayKey = today
		b.counts = make(map[string]int)
		b.spentUSD = 0
	}
	b.spentUSD += costUSD
}

func (b *BudgetGuard) currentSpend(ctx context.Context, today string) float64 {
	if b.redis != nil {
		var val float64
		if ok, err := b.redis.GetJSON(ctx, "aisearch:spend:"+today, &val); err == nil && ok {
			return val
		}
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.dayKey != today {
		return 0
	}
	return b.spentUSD
}
