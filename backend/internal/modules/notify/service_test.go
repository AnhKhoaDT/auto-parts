package notify

import (
	"context"
	"fmt"
	"slices"
	"testing"

	"github.com/google/uuid"
)

type fakeStore struct {
	Store
	order Order
	sent  *[]string
}

func (f fakeStore) Order(context.Context, string) (Order, error) { return f.order, nil }

func (f fakeStore) Add(_ context.Context, _ uuid.UUID, audience, kind string, _ map[string]any) error {
	*f.sent = append(*f.sent, fmt.Sprintf("%s:%s", audience, kind))
	return nil
}

func (f fakeStore) AddAdmin(context.Context, string, string, string) error {
	*f.sent = append(*f.sent, "admin")
	return nil
}

type noPush struct{}

func (noPush) PublishNotification(uuid.UUID, uuid.UUID, bool) {}

func TestOrderStatusNeverEchoesToWhoChangedIt(t *testing.T) {
	customer, owner := uuid.New(), uuid.New()
	for actor, want := range map[string][]string{
		"seller": {"web:order_status", "admin"},
		"admin":  {"web:order_status", "seller:order_status"},
	} {
		sent := []string{}
		NewService(fakeStore{order: Order{CustomerID: &customer, OwnerID: &owner}, sent: &sent}, noPush{}).
			OrderStatusChanged(context.Background(), "KV-1", actor)
		if !slices.Equal(sent, want) {
			t.Fatalf("%s: got %v want %v", actor, sent, want)
		}
	}
}
