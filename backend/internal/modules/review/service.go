package review

import (
	"context"
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
)

var (
	ErrInvalidInput = errors.New("rating must be 1-5 and comment at most 1000 characters")
	ErrNotAllowed   = errors.New("only a completed order can be reviewed, once per product")
)

// Store is the persistence the review rules need.
type Store interface {
	List(ctx context.Context, productID uuid.UUID) ([]Review, error)
	Pending(ctx context.Context, userID uuid.UUID) ([]Pending, error)
	Create(ctx context.Context, userID uuid.UUID, in CreateInput) (bool, error)
	Manage(ctx context.Context, shop *uuid.UUID) ([]Managed, error)
	Reply(ctx context.Context, id, shop uuid.UUID, reply string) (bool, error)
	SetHidden(ctx context.Context, id uuid.UUID, hidden bool) (bool, error)
}

type Service struct {
	store     Store
	onCreated func(ctx context.Context, productID uuid.UUID, rating int)
}

// SetCreatedHook registers a callback invoked after a review is saved.
func (s *Service) SetCreatedHook(hook func(ctx context.Context, productID uuid.UUID, rating int)) {
	s.onCreated = hook
}

func NewService(store Store) *Service {
	return &Service{store: store}
}

// List returns public reviews with the buyer name masked.
func (s *Service) List(ctx context.Context, productID uuid.UUID) ([]Review, error) {
	reviews, err := s.store.List(ctx, productID)
	for i := range reviews {
		reviews[i].Author = mask(reviews[i].Author)
	}
	return reviews, err
}

func (s *Service) Pending(ctx context.Context, userID uuid.UUID) ([]Pending, error) {
	return s.store.Pending(ctx, userID)
}

func (s *Service) Create(ctx context.Context, userID uuid.UUID, in CreateInput) error {
	in.Comment = strings.TrimSpace(in.Comment)
	if in.Rating < 1 || in.Rating > 5 || utf8.RuneCountInString(in.Comment) > 1000 {
		return ErrInvalidInput
	}
	created, err := s.store.Create(ctx, userID, in)
	if err != nil {
		return err
	}
	if !created {
		return ErrNotAllowed
	}
	if s.onCreated != nil {
		s.onCreated(ctx, in.ProductID, in.Rating)
	}
	return nil
}

// mask keeps the first letter of each word so a public review does not expose a full name.
func mask(name string) string {
	words := strings.Fields(name)
	for i, word := range words {
		first, _ := utf8.DecodeRuneInString(word)
		words[i] = string(first) + "***"
	}
	return strings.Join(words, " ")
}

// Manage shows buyer names masked to shops and admin alike.
func (s *Service) Manage(ctx context.Context, shop *uuid.UUID) ([]Managed, error) {
	items, err := s.store.Manage(ctx, shop)
	for i := range items {
		items[i].Author = mask(items[i].Author)
	}
	return items, err
}

func (s *Service) Reply(ctx context.Context, id, shop uuid.UUID, reply string) error {
	reply = strings.TrimSpace(reply)
	if utf8.RuneCountInString(reply) > 1000 {
		return ErrInvalidInput
	}
	done, err := s.store.Reply(ctx, id, shop, reply)
	if err == nil && !done {
		return ErrNotAllowed
	}
	return err
}

func (s *Service) SetHidden(ctx context.Context, id uuid.UUID, hidden bool) error {
	done, err := s.store.SetHidden(ctx, id, hidden)
	if err == nil && !done {
		return ErrNotAllowed
	}
	return err
}
