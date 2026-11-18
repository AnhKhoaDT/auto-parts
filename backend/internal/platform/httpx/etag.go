package httpx

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	defaultCacheTTL = 60 * time.Second
	maxCacheEntries = 1000
)

// cacheEntry holds cached response body and ETag metadata.
type cacheEntry struct {
	etag        string
	contentType string
	body        []byte
	statusCode  int
	cachedAt    time.Time
}

type memoryCacheStore struct {
	mu      sync.RWMutex
	entries map[string]cacheEntry
	ttl     time.Duration
}

var globalCache = &memoryCacheStore{
	entries: make(map[string]cacheEntry),
	ttl:     defaultCacheTTL,
}

// InvalidateCache clears all cached responses when mutations occur.
func InvalidateCache() {
	globalCache.mu.Lock()
	globalCache.entries = make(map[string]cacheEntry)
	globalCache.mu.Unlock()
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

// ETag middleware provides in-memory caching and responds 304 in sub-millisecond.
func ETag(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		// Invalidate cache when any data mutation succeeds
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

		// Serve directly from in-memory cache when fresh
		globalCache.mu.RLock()
		cached, found := globalCache.entries[cacheKey]
		globalCache.mu.RUnlock()

		if found && time.Since(cached.cachedAt) < globalCache.ttl {
			w.Header().Set("ETag", cached.etag)
			w.Header().Set("Cache-Control", "no-cache")

			if ifNoneMatch != "" && (ifNoneMatch == cached.etag || strings.Contains(ifNoneMatch, cached.etag)) {
				w.WriteHeader(http.StatusNotModified)
				return
			}

			if cached.statusCode == http.StatusOK && len(cached.body) > 0 {
				if cached.contentType != "" {
					w.Header().Set("Content-Type", cached.contentType)
				}
				w.WriteHeader(http.StatusOK)
				w.Write(cached.body)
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

		// Evict stale entries if map exceeds maximum threshold
		globalCache.mu.Lock()
		if len(globalCache.entries) >= maxCacheEntries {
			globalCache.entries = make(map[string]cacheEntry)
		}
		globalCache.entries[cacheKey] = cacheEntry{
			etag:        etag,
			contentType: rb.Header().Get("Content-Type"),
			body:        bodyBytes,
			statusCode:  rb.statusCode,
			cachedAt:    time.Now(),
		}
		globalCache.mu.Unlock()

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
