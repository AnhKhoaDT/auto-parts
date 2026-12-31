package seller

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

type fakeStore struct {
	existingHash string
	products     map[uuid.UUID]SellerProduct
	orders       map[string]SellerOrder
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
func (f *fakeStore) SubmissionState(context.Context, uuid.UUID) (bool, bool, string, error) {
	return false, false, "", nil
}

func (f *fakeStore) ApplyFeeChange(_ context.Context, _ *uuid.UUID, change func() error) ([]FeeState, error) {
	return nil, change()
}

func (f *fakeStore) UpdateStatus(ctx context.Context, sellerID uuid.UUID, status, _ string) (*Seller, string, error) {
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
func (f *fakeStore) ListSellerOrders(ctx context.Context, sellerID uuid.UUID, filter OrderFilter) (*SellerOrderPage, error) {
	return nil, nil
}
func (f *fakeStore) GetSellerOrderByCode(ctx context.Context, sellerID uuid.UUID, code string) (*SellerOrder, error) {
	o, ok := f.orders[code]
	if !ok || o.SellerID != sellerID {
		return nil, ErrNotFound
	}
	return &o, nil
}
func (f *fakeStore) SellerOrderSummary(context.Context, uuid.UUID) (*SellerOrderSummary, error) {
	return nil, nil
}
func (f *fakeStore) UpdateCommissionRate(ctx context.Context, sellerID uuid.UUID, rate float64) (*Seller, error) {
	return &Seller{ID: sellerID, CommissionRate: rate}, nil
}
func (f *fakeStore) ListSellerCoupons(ctx context.Context, sellerID uuid.UUID) ([]SellerCoupon, error) {
	return nil, nil
}
func (f *fakeStore) CreateSellerCoupon(ctx context.Context, sellerID uuid.UUID, in UpsertSellerCouponInput) (*SellerCoupon, error) {
	return &SellerCoupon{ID: uuid.New(), SellerID: sellerID, Code: in.Code, DiscountType: in.DiscountType, DiscountValue: in.DiscountValue}, nil
}
func (f *fakeStore) UpdateSellerCoupon(ctx context.Context, sellerID, couponID uuid.UUID, in UpsertSellerCouponInput) (*SellerCoupon, error) {
	return nil, ErrNotFound
}
func (f *fakeStore) DeleteSellerCoupon(ctx context.Context, sellerID, couponID uuid.UUID) error {
	return ErrNotFound
}
func (f *fakeStore) GetFeeSettings(ctx context.Context) (*FeeSettings, error) {
	return &FeeSettings{ID: "default", FeeMode: "PERCENT"}, nil
}
func (f *fakeStore) UpdateFeeSettings(ctx context.Context, in UpdateFeeSettingsInput) (*FeeSettings, error) {
	return &FeeSettings{ID: "default", FeeMode: in.FeeMode, DefaultCommissionRate: in.DefaultCommissionRate}, nil
}
func (f *fakeStore) GetSellerDetail(ctx context.Context, sellerID uuid.UUID) (*SellerDetail, error) {
	return &SellerDetail{Seller: Seller{ID: sellerID}}, nil
}
func (f *fakeStore) AdminUpdateSeller(ctx context.Context, sellerID uuid.UUID, in AdminUpdateSellerInput) (*SellerDetail, error) {
	return &SellerDetail{Seller: Seller{ID: sellerID, ShopName: in.ShopName}}, nil
}
func (f *fakeStore) DeleteSeller(ctx context.Context, sellerID uuid.UUID) (*Seller, error) {
	return &Seller{ID: sellerID}, nil
}
func (f *fakeStore) RegisterWithAccount(ctx context.Context, in RegisterSellerInput, passwordHash string) (*Seller, error) {
	if f.existingHash != "" {
		return nil, ErrEmailExists
	}
	return &Seller{ID: uuid.New(), ShopName: in.ShopName, ApprovalStatus: StatusPending}, nil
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
	svc.SetOrderTransition(func(_ context.Context, shop uuid.UUID, code, _, _ string) error {
		if store.orders[code].SellerID != shop {
			return ErrNotFound
		}
		return nil
	})
	if _, err := svc.UpdateOrderStatus(context.Background(), sellerA, "ORD-B1", "DANG_XU_LY", ""); err != ErrNotFound {
		t.Fatalf("seller A updated seller B order, got err=%v", err)
	}
}

func TestShopCancelNeedsReason(t *testing.T) {
	svc := NewService(&fakeStore{}, nil)
	if _, err := svc.UpdateOrderStatus(context.Background(), uuid.New(), "ORD-1", "DA_HUY", " "); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("cancel without reason: %v", err)
	}
}

func (f *fakeStore) ActiveCredentials(context.Context, string) (uuid.UUID, string, error) {
	return uuid.New(), f.existingHash, nil
}

func TestRegisterWithExistingAccountNeedsItsPassword(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("Password123!"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	svc := NewService(&fakeStore{existingHash: string(hash)}, nil)
	in := RegisterSellerInput{AcceptTerms: true, FullName: "Nguyen Van A", Email: "a@example.com", Password: "wrong-password", Phone: "0901234567", ShopName: "Shop A", Address: "1 Test",
		Verification: Verification{LegalType: "INDIVIDUAL", LegalName: "Nguyen Van A", IDNumber: "001099012345", TaxCode: "0312345678", Address: "1 Test"}}

	noIdentity := in
	noIdentity.Verification = Verification{}
	if _, err := svc.Register(context.Background(), noIdentity); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("registration without identity: %v", err)
	}

	if _, err := svc.Register(context.Background(), in); !errors.Is(err, ErrEmailExists) {
		t.Fatalf("wrong password must not open a shop, got %v", err)
	}
	in.Password = "Password123!"
	if _, err := svc.Register(context.Background(), in); err != nil {
		t.Fatalf("owner should open a shop, got %v", err)
	}
}

func (f *fakeStore) UpdateProfile(context.Context, uuid.UUID, ApplySellerInput) error { return nil }

func (f *fakeStore) GenerateStatements(context.Context, string, time.Time) error { return nil }
func (f *fakeStore) ListStatements(context.Context, string, *uuid.UUID) ([]FeeStatement, error) {
	return nil, nil
}
func (f *fakeStore) MarkStatementPaid(context.Context, uuid.UUID, uuid.UUID, string) error {
	return nil
}
