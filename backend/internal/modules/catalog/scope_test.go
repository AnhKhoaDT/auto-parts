package catalog

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/go-chi/chi/v5"
)

// Without a verified shop in context, no Seller Center write may pass the ownership guard.
func TestOwnedByRejectsRequestsWithoutShop(t *testing.T) {
	h := &Handler{}
	r := chi.NewRouter()
	r.With(h.ownedBy("product", "id")).Delete("/products/{id}", func(http.ResponseWriter, *http.Request) {
		t.Fatal("guard let the request through")
	})

	req := httptest.NewRequest(http.MethodDelete, "/products/0b6f6f0e-8a3f-4c1e-9a55-2f6f2d1a7c11", nil)
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)

	if rec.Code != http.StatusNotFound {
		t.Fatalf("got %d, want 404", rec.Code)
	}
	if sellerScope(req.Context()) != nil || !isPublic(req.Context()) || canManage(req, "CUSTOMER") {
		t.Fatal("anonymous request must have no shop scope and no manage rights")
	}
}
