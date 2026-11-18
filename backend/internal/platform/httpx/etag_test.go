package httpx

import (
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
)

func TestETagInMemoryCaching(t *testing.T) {
	InvalidateCache()

	var handlerCalls int32

	handler := ETag(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		atomic.AddInt32(&handlerCalls, 1)
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"message":"hello world"}`))
	}))

	// 1. Initial call should run inner handler and set ETag
	req1 := httptest.NewRequest(http.MethodGet, "/test-resource", nil)
	rec1 := httptest.NewRecorder()
	handler.ServeHTTP(rec1, req1)

	if rec1.Code != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", rec1.Code)
	}
	etag := rec1.Header().Get("ETag")
	if etag == "" {
		t.Fatalf("expected non-empty ETag")
	}
	if calls := atomic.LoadInt32(&handlerCalls); calls != 1 {
		t.Fatalf("expected 1 handler call, got %d", calls)
	}

	// 2. Second call with If-None-Match should return 304 WITHOUT calling inner handler
	req2 := httptest.NewRequest(http.MethodGet, "/test-resource", nil)
	req2.Header.Set("If-None-Match", etag)
	rec2 := httptest.NewRecorder()
	handler.ServeHTTP(rec2, req2)

	if rec2.Code != http.StatusNotModified {
		t.Fatalf("expected 304 Not Modified, got %d", rec2.Code)
	}
	if calls := atomic.LoadInt32(&handlerCalls); calls != 1 {
		t.Fatalf("expected still 1 handler call (served from RAM), got %d", calls)
	}

	// 3. Third call without If-None-Match should return 200 from RAM without calling inner handler
	req3 := httptest.NewRequest(http.MethodGet, "/test-resource", nil)
	rec3 := httptest.NewRecorder()
	handler.ServeHTTP(rec3, req3)

	if rec3.Code != http.StatusOK {
		t.Fatalf("expected 200 OK from RAM, got %d", rec3.Code)
	}
	if calls := atomic.LoadInt32(&handlerCalls); calls != 1 {
		t.Fatalf("expected still 1 handler call (cached body in RAM), got %d", calls)
	}

	// 4. Mutation request should invalidate the cache
	mutationReq := httptest.NewRequest(http.MethodPost, "/test-resource", nil)
	mutationRec := httptest.NewRecorder()
	mutationHandler := ETag(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusCreated)
	}))
	mutationHandler.ServeHTTP(mutationRec, mutationReq)

	// 5. Subsequent GET should run inner handler again
	req4 := httptest.NewRequest(http.MethodGet, "/test-resource", nil)
	rec4 := httptest.NewRecorder()
	handler.ServeHTTP(rec4, req4)

	if calls := atomic.LoadInt32(&handlerCalls); calls != 2 {
		t.Fatalf("expected 2 handler calls after cache invalidation, got %d", calls)
	}
}
