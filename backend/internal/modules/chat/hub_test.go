package chat

import (
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestHubIsolatesSellerStreams(t *testing.T) {
	hub := NewHub()
	sellerA := uuid.New()
	sellerB := uuid.New()
	userID := uuid.New()

	chA, unsubA := hub.SubscribeSeller(sellerA)
	defer unsubA()
	chB, unsubB := hub.SubscribeSeller(sellerB)
	defer unsubB()
	chU, unsubU := hub.SubscribeUser(userID)
	defer unsubU()

	chAdmin, unsubAdmin := hub.SubscribeAdmin()
	defer unsubAdmin()

	hub.PublishToSeller(sellerA, userID, &Conversation{}, &Message{Content: "hello A"})

	select {
	case evt := <-chA:
		if evt.Message == nil || evt.Message.Content != "hello A" {
			t.Fatalf("unexpected message for seller A: %+v", evt)
		}
	case <-time.After(100 * time.Millisecond):
		t.Fatal("seller A did not receive event")
	}

	select {
	case evt := <-chU:
		if evt.Message == nil || evt.Message.Content != "hello A" {
			t.Fatalf("unexpected message for user: %+v", evt)
		}
	case <-time.After(100 * time.Millisecond):
		t.Fatal("user did not receive event")
	}

	select {
	case evt := <-chB:
		t.Fatalf("seller B leaked event meant for seller A: %+v", evt)
	case <-time.After(30 * time.Millisecond):
	}

	select {
	case evt := <-chAdmin:
		t.Fatalf("admin received a private shop message: %+v", evt)
	case <-time.After(30 * time.Millisecond):
	}
}
