package httpx

import (
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
)

type rateEntry struct {
	count   int
	resetAt time.Time
}

// RateLimit restricts requests per client IP within a fixed time window.
func RateLimit(maxRequests int, window time.Duration) func(http.Handler) http.Handler {
	var mu sync.Mutex
	buckets := make(map[string]rateEntry)

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ip := extractClientIP(r)
			now := time.Now().UTC()

			mu.Lock()
			// Prune expired buckets lazily when map grows to avoid unbounded memory.
			if len(buckets) > 1000 {
				for k, v := range buckets {
					if now.After(v.resetAt) {
						delete(buckets, k)
					}
				}
			}
			entry, ok := buckets[ip]
			if !ok || now.After(entry.resetAt) {
				entry = rateEntry{count: 0, resetAt: now.Add(window)}
			}
			entry.count++
			buckets[ip] = entry
			remaining := maxRequests - entry.count
			retryAfter := int(entry.resetAt.Sub(now).Seconds()) + 1
			mu.Unlock()

			if remaining < 0 {
				w.Header().Set("Retry-After", strconv.Itoa(retryAfter))
				Error(w, http.StatusTooManyRequests, "ERR_RATE_LIMIT", "Too many requests, please try again later")
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

func extractClientIP(r *http.Request) string {
	if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
		parts := strings.Split(xff, ",")
		if len(parts) > 0 {
			return strings.TrimSpace(parts[0])
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}
