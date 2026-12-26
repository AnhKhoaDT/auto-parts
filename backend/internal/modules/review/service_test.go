package review

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
)

type fakeStore struct {
	Store
	created bool
}

func (f fakeStore) Create(context.Context, uuid.UUID, CreateInput) (bool, error) {
	return f.created, nil
}

func TestCreateValidatesRatingAndEligibility(t *testing.T) {
	ctx := context.Background()
	for _, rating := range []int{0, 6} {
		if err := NewService(fakeStore{created: true}).Create(ctx, uuid.New(), CreateInput{Rating: rating}); !errors.Is(err, ErrInvalidInput) {
			t.Fatalf("rating %d: %v", rating, err)
		}
	}
	if err := NewService(fakeStore{}).Create(ctx, uuid.New(), CreateInput{Rating: 5}); !errors.Is(err, ErrNotAllowed) {
		t.Fatalf("expected ErrNotAllowed, got %v", err)
	}
	if got := mask("Trần Anh Khoa"); got != "T*** A*** K***" {
		t.Fatalf("mask = %q", got)
	}
}
