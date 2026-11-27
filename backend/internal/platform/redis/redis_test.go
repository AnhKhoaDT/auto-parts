package redis

import (
	"context"
	"testing"
)

func TestNewClient_EmptyURL(t *testing.T) {
	client, err := NewClient("")
	if err == nil {
		t.Fatalf("expected error for empty URL, got nil")
	}
	if client != nil {
		t.Fatalf("expected nil client for empty URL")
	}
}

func TestNewClient_InvalidURL(t *testing.T) {
	client, err := NewClient("invalid-url-scheme")
	if err == nil {
		t.Fatalf("expected error for invalid URL, got nil")
	}
	if client != nil {
		t.Fatalf("expected nil client for invalid URL")
	}
}

func TestNewClient_UnreachableHost(t *testing.T) {
	client, err := NewClient("redis://127.0.0.1:54321")
	if err == nil {
		if client != nil {
			_ = client.Close()
		}
		t.Fatalf("expected error for unreachable host, got nil")
	}
	if client != nil {
		t.Fatalf("expected nil client on connection failure")
	}
}

func TestNilClient_SafeOperations(t *testing.T) {
	var client *Client
	ctx := context.Background()

	if err := client.SetJSON(ctx, "test", "val", 0); err != nil {
		t.Fatalf("expected nil error on nil client SetJSON")
	}
	var val string
	found, err := client.GetJSON(ctx, "test", &val)
	if found || err != nil {
		t.Fatalf("expected false, nil on nil client GetJSON")
	}
	if err := client.Del(ctx, "test"); err != nil {
		t.Fatalf("expected nil error on nil client Del")
	}
	if err := client.FlushPattern(ctx, "test:*"); err != nil {
		t.Fatalf("expected nil error on nil client FlushPattern")
	}
	if err := client.Close(); err != nil {
		t.Fatalf("expected nil error on nil client Close")
	}
}
