package seller

import (
	"context"
	"testing"

	"github.com/google/uuid"
)

type fakeStore struct {
	products map[uuid.UUID]SellerProduct
	orders   map[string]SellerOrder
}

func (f *fakeStore) Apply(ctx context.Context, userID uuid.UUID, in ApplySellerInput) (*Seller, error) {
	return &Seller{ID: uuid.New(), UserID: &userID, ShopName: in.ShopName, ApprovalStatus: StatusPending}, nil
}
func (f *fakeStore) GetByUserID(ctx context.Context, userID uuid.UUID) (*Seller, error) {
	return nil, ErrNotFound
}
func (f *fakeStore) LookupApprovedSellerID(ctx context.Context, userID uuid.UUID) (uuid.UUID, error) {
	return uuid.Nil, ErrForbidden
}
func (f *fakeStore) GetPublicBySlug(ctx context.Context, slug string) (*PublicShopResponse, error) {
	return nil, ErrNotFound
}
func (f *fakeStore) ListAdmin(ctx context.Context, status string) ([]Seller, error) {
	return nil, nil
}
func (f *fakeStore) UpdateStatus(ctx context.Context, sellerID uuid.UUID, status string) (*Seller, string, error) {
	return &Seller{ID: sellerID, ApprovalStatus: status}, "", nil
}
func (f *fakeStore) ListSellerProducts(ctx context.Context, sellerID uuid.UUID) ([]SellerProduct, error) {
	return nil, nil
}
func (f *fakeStore) CreateSellerProduct(ctx context.Context, sellerID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error) {
	p := SellerProduct{ID: uuid.New(), SellerID: sellerID, Name: in.Name, OEMNumber: in.OEMNumber, SKU: in.SKU, RetailPrice: in.RetailPrice}
	f.products[p.ID] = p
	return &p, nil
}
func (f *fakeStore) UpdateSellerProduct(ctx context.Context, sellerID, productID uuid.UUID, in UpsertSellerProductInput) (*SellerProduct, error) {
	p, ok := f.products[productID]
	if !ok || p.SellerID != sellerID {
		return nil, ErrNotFound
	}
	p.Name = in.Name
	f.products[productID] = p
	return &p, nil
}
func (f *fakeStore) DeleteSellerProduct(ctx context.Context, sellerID, productID uuid.UUID) error {
	p, ok := f.products[productID]
	if !ok || p.SellerID != sellerID {
		return ErrNotFound
	}
	delete(f.products, productID)
	return nil
}
func (f *fakeStore) ListSellerOrders(ctx context.Context, sellerID uuid.UUID, status string) ([]SellerOrder, error) {
	return nil, nil
}
func (f *fakeStore) GetSellerOrderByCode(ctx context.Context, sellerID uuid.UUID, code string) (*SellerOrder, error) {
	o, ok := f.orders[code]
	if !ok || o.SellerID != sellerID {
		return nil, ErrNotFound
	}
	return &o, nil
}
func (f *fakeStore) UpdateSellerOrderStatus(ctx context.Context, sellerID uuid.UUID, code, status string) (*SellerOrder, error) {
	o, ok := f.orders[code]
	if !ok || o.SellerID != sellerID {
		return nil, ErrNotFound
	}
	if !isValidOrderStatusTransition(o.Status, status) {
		return nil, ErrInvalidStatus
	}
	o.Status = status
	f.orders[code] = o
	return &o, nil
}

func TestCrossSellerIDORIsolation(t *testing.T) {
	store := &fakeStore{
		products: make(map[uuid.UUID]SellerProduct),
		orders:   make(map[string]SellerOrder),
	}
	svc := NewService(store, nil)
	sellerA := uuid.New()
	sellerB := uuid.New()
	validInput := UpsertSellerProductInput{
		Name:        "Má phanh trước",
		OEMNumber:   "04465-0D120",
		SKU:         "SKU-A1",
		Grade:       "OEM",
		RetailPrice: 450000,
	}

	prodB, err := svc.CreateProduct(context.Background(), sellerB, validInput)
	if err != nil {
		t.Fatalf("create product B failed: %v", err)
	}
	if _, err := svc.UpdateProduct(context.Background(), sellerA, prodB.ID, validInput); err != ErrNotFound {
		t.Fatalf("seller A updated seller B product, got err=%v", err)
	}
	if err := svc.DeleteProduct(context.Background(), sellerA, prodB.ID); err != ErrNotFound {
		t.Fatalf("seller A deleted seller B product, got err=%v", err)
	}

	store.orders["ORD-B1"] = SellerOrder{OrderCode: "ORD-B1", SellerID: sellerB, Status: "CHO_THANH_TOAN"}
	if _, err := svc.GetOrderByCode(context.Background(), sellerA, "ORD-B1"); err != ErrNotFound {
		t.Fatalf("seller A read seller B order, got err=%v", err)
	}
	if _, err := svc.UpdateOrderStatus(context.Background(), sellerA, "ORD-B1", "DANG_XU_LY"); err != ErrNotFound {
		t.Fatalf("seller A updated seller B order, got err=%v", err)
	}
}

func TestValidateOrderTransitions(t *testing.T) {
	if !isValidOrderStatusTransition("CHO_THANH_TOAN", "DANG_XU_LY") {
		t.Fatal("expected CHO_THANH_TOAN -> DANG_XU_LY valid")
	}
	if isValidOrderStatusTransition("HOAN_THANH", "DANG_XU_LY") {
		t.Fatal("expected HOAN_THANH -> DANG_XU_LY invalid")
	}
}
