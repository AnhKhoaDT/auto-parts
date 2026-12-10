package httpx

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"time"
)

const defaultCacheTTL = 60 * time.Second

// RedisClient represents the operations required for distributed ETag caching.
type RedisClient interface {
	Get(ctx context.Context, key string) ([]byte, error)
	Set(ctx context.Context, key string, val []byte, ttl time.Duration) error
	FlushPattern(ctx context.Context, pattern string) error
	Ping(ctx context.Context) error
}

// cacheEntry holds cached response body and ETag metadata.
type cacheEntry struct {
	ETag        string    `json:"etag"`
	ContentType string    `json:"content_type"`
	Body        []byte    `json:"body"`
	StatusCode  int       `json:"status_code"`
	CachedAt    time.Time `json:"cached_at"`
}

var (
	redisClientMu sync.RWMutex
	activeRedis   RedisClient
)

// SetRedisClient configures distributed caching exclusively backed by Redis.
func SetRedisClient(client RedisClient) {
	redisClientMu.Lock()
	defer redisClientMu.Unlock()
	activeRedis = client
}

// InvalidateCache flushes all distributed ETag cache keys on Redis.
func InvalidateCache() {
	redisClientMu.RLock()
	client := activeRedis
	redisClientMu.RUnlock()

	if client != nil {
		_ = client.FlushPattern(context.Background(), "etag:*")
	}
}

// fetchCachedEntry retrieves cached response exclusively from Redis.
func fetchCachedEntry(ctx context.Context, key string) (*cacheEntry, bool) {
	redisClientMu.RLock()
	client := activeRedis
	redisClientMu.RUnlock()

	if client == nil {
		return nil, false
	}

	raw, err := client.Get(ctx, "etag:"+key)
	if err != nil || len(raw) == 0 {
		return nil, false
	}

	var entry cacheEntry
	if err := json.Unmarshal(raw, &entry); err != nil {
		return nil, false
	}
	return &entry, true
}

// storeCachedEntry saves response to Redis with configured TTL.
func storeCachedEntry(ctx context.Context, key string, entry cacheEntry) {
	redisClientMu.RLock()
	client := activeRedis
	redisClientMu.RUnlock()

	if client == nil {
		return
	}

	if payload, err := json.Marshal(entry); err == nil {
		_ = client.Set(ctx, "etag:"+key, payload, defaultCacheTTL)
	}
}

// getCacheKey builds an isolated cache key combining path, query, and actor identity.
func getCacheKey(r *http.Request) string {
	key := r.URL.RequestURI()
	if c, err := r.Cookie("kv_admin_access_token"); err == nil && c.Value != "" {
		key += "|admin:" + quickSignature(c.Value)
	} else if c, err := r.Cookie("kv_access_token"); err == nil && c.Value != "" {
		key += "|user:" + quickSignature(c.Value)
	} else if auth := r.Header.Get("Authorization"); auth != "" {
		key += "|auth:" + quickSignature(auth)
	}
	return key
}

// quickSignature extracts a compact fingerprint from token strings.
func quickSignature(s string) string {
	if len(s) > 16 {
		return s[len(s)-16:]
	}
	return s
}

// responseBuffer wraps http.ResponseWriter to capture payload for ETag calculation.
type responseBuffer struct {
	http.ResponseWriter
	buffer     *bytes.Buffer
	statusCode int
}

func (rb *responseBuffer) Write(b []byte) (int, error) {
	return rb.buffer.Write(b)
}

func (rb *responseBuffer) WriteHeader(statusCode int) {
	rb.statusCode = statusCode
}

// statusTracker captures response status code for mutation invalidation.
type statusTracker struct {
	http.ResponseWriter
	statusCode int
}

func (st *statusTracker) WriteHeader(code int) {
	st.statusCode = code
	st.ResponseWriter.WriteHeader(code)
}

// ETag middleware provides pure Redis-backed caching with instant pass-through fallback.
func ETag(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "/chat/") {
			next.ServeHTTP(w, r)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			tracker := &statusTracker{ResponseWriter: w, statusCode: http.StatusOK}
			next.ServeHTTP(tracker, r)
			if tracker.statusCode < 400 {
				InvalidateCache()
			}
			return
		}

		cacheKey := getCacheKey(r)
		ifNoneMatch := r.Header.Get("If-None-Match")

		if cached, found := fetchCachedEntry(r.Context(), cacheKey); found {
			w.Header().Set("ETag", cached.ETag)
			w.Header().Set("Cache-Control", "no-cache")

			if ifNoneMatch != "" && (ifNoneMatch == cached.ETag || strings.Contains(ifNoneMatch, cached.ETag)) {
				w.WriteHeader(http.StatusNotModified)
				return
			}

			if cached.StatusCode == http.StatusOK && len(cached.Body) > 0 {
				if cached.ContentType != "" {
					w.Header().Set("Content-Type", cached.ContentType)
				}
				w.WriteHeader(http.StatusOK)
				w.Write(cached.Body)
				return
			}
		}

		rb := &responseBuffer{
			ResponseWriter: w,
			buffer:         &bytes.Buffer{},
			statusCode:     http.StatusOK,
		}

		next.ServeHTTP(rb, r)

		if rb.statusCode != http.StatusOK {
			w.WriteHeader(rb.statusCode)
			w.Write(rb.buffer.Bytes())
			return
		}

		bodyBytes := rb.buffer.Bytes()
		hash := sha256.Sum256(bodyBytes)
		etag := `W/"` + hex.EncodeToString(hash[:8]) + `"`

		entry := cacheEntry{
			ETag:        etag,
			ContentType: rb.Header().Get("Content-Type"),
			Body:        bodyBytes,
			StatusCode:  rb.statusCode,
			CachedAt:    time.Now(),
		}
		storeCachedEntry(r.Context(), cacheKey, entry)

		w.Header().Set("ETag", etag)
		w.Header().Set("Cache-Control", "no-cache")

		if ifNoneMatch != "" && (ifNoneMatch == etag || strings.Contains(ifNoneMatch, etag)) {
			w.WriteHeader(http.StatusNotModified)
			return
		}

		w.WriteHeader(rb.statusCode)
		w.Write(bodyBytes)
	})
}
