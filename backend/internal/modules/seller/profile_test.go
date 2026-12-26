package seller

import (
	"context"
	"errors"
	"testing"

	"autoparts-backend/internal/platform/authz"

	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
)

type bankStore struct{ fakeStore }

func (*bankStore) GetByUserID(context.Context, uuid.UUID) (*Seller, error) {
	return &Seller{BankAccountNumber: "111122223333"}, nil
}

func TestBankChangeNeedsPassword(t *testing.T) {
	hash, err := bcrypt.GenerateFromPassword([]byte("Password123!"), bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	svc := NewService(&bankStore{fakeStore{existingHash: string(hash)}}, nil)
	in := ProfileUpdate{ApplySellerInput: ApplySellerInput{ShopName: "Shop A", Phone: "0901234567", Address: "1 Test", BankAccountNumber: "999988887777"}}
	update := func() error {
		return svc.UpdateProfile(context.Background(), authz.Actor{ID: uuid.New()}, uuid.New(), in, "")
	}

	if err := update(); !errors.Is(err, ErrWrongPassword) {
		t.Fatalf("no password: %v", err)
	}
	in.CurrentPassword = "Password123!"
	if err := update(); err != nil {
		t.Fatalf("right password: %v", err)
	}
}
