package httpx

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

type mockRedisClient struct {
	mu      sync.Mutex
	storage map[string][]byte
	flushes int
}

func newMockRedisClient() *mockRedisClient {
	return &mockRedisClient{storage: make(map[string][]byte)}
}

func (m *mockRedisClient) Get(ctx context.Context, key string) ([]byte, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	val, ok := m.storage[key]
	if !ok {
		return nil, errors.New("key not found")
	}
	return val, nil
}

func (m *mockRedisClient) Set(ctx context.Context, key string, val []byte, ttl time.Duration) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.storage[key] = val
	return nil
}

func (m *mockRedisClient) FlushPattern(ctx context.Context, pattern string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.flushes++
	m.storage = make(map[string][]byte)
	return nil
}

func (m *mockRedisClient) Ping(ctx context.Context) error {
	return nil
}

func TestETagWithoutRedis(t *testing.T) {
	SetRedisClient(nil)

	var handlerCalls int32
	handler := ETag(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&handlerCalls, 1)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"message":"direct db output"}`))
	}))

	// Initial request computes ETag dynamically
	req1 := httptest.NewRequest(http.MethodGet, "/direct-resource", nil)
	rec1 := httptest.NewRecorder()
	handler.ServeHTTP(rec1, req1)

	if rec1.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", rec1.Code)
	}
	etag := rec1.Header().Get("ETag")
	if etag == "" {
		t.Fatalf("expected non-empty ETag")
	}

	// Request with If-None-Match matches calculated ETag and returns 304
	req2 := httptest.NewRequest(http.MethodGet, "/direct-resource", nil)
	req2.Header.Set("If-None-Match", etag)
	rec2 := httptest.NewRecorder()
	handler.ServeHTTP(rec2, req2)

	if rec2.Code != http.StatusNotModified {
		t.Fatalf("expected 304 Not Modified, got %d", rec2.Code)
	}
}

func TestETagWithRedis(t *testing.T) {
	mockRedis := newMockRedisClient()
	SetRedisClient(mockRedis)
	defer SetRedisClient(nil)

	var handlerCalls int32
	handler := ETag(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&handlerCalls, 1)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"data":"redis payload"}`))
	}))

	// Initial request populates Redis
	req1 := httptest.NewRequest(http.MethodGet, "/redis-resource", nil)
	rec1 := httptest.NewRecorder()
	handler.ServeHTTP(rec1, req1)

	if rec1.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", rec1.Code)
	}
	etag := rec1.Header().Get("ETag")

	// Verify key was saved to Redis
	mockRedis.mu.Lock()
	entryBytes, exists := mockRedis.storage["etag:/redis-resource"]
	mockRedis.mu.Unlock()

	if !exists || len(entryBytes) == 0 {
		t.Fatalf("expected cache entry to be saved in Redis")
	}

	// Subsequent request served directly from Redis (handler not called again)
	req2 := httptest.NewRequest(http.MethodGet, "/redis-resource", nil)
	req2.Header.Set("If-None-Match", etag)
	rec2 := httptest.NewRecorder()
	handler.ServeHTTP(rec2, req2)

	if rec2.Code != http.StatusNotModified {
		t.Fatalf("expected 304 Not Modified from Redis, got %d", rec2.Code)
	}
	if calls := atomic.LoadInt32(&handlerCalls); calls != 1 {
		t.Fatalf("expected 1 handler call, got %d", calls)
	}

	// Mutation clears Redis cache
	mutReq := httptest.NewRequest(http.MethodPut, "/redis-resource", nil)
	mutRec := httptest.NewRecorder()
	mutHandler := ETag(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	mutHandler.ServeHTTP(mutRec, mutReq)

	if mockRedis.flushes == 0 {
		t.Fatalf("expected Redis FlushPattern on mutation")
	}
}
