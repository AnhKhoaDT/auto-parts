package otpsms

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestUnconfiguredIsNil(t *testing.T) {
	for _, cfg := range []Config{
		{}, {APIKey: "k", SecretKey: "s"},
		{Channel: "sms", APIKey: "k", SecretKey: "s", Brandname: "b", SMSTemplate: "no placeholder"},
		{Channel: "email", APIKey: "k", SecretKey: "s", ZaloOAID: "o", ZNSTemplate: "t"},
	} {
		if New(cfg) != nil {
			t.Fatalf("expected nil for %+v", cfg)
		}
	}
}

func TestSendCodeReportsRefusal(t *testing.T) {
	result := `{"CodeResult":"100"}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { _, _ = w.Write([]byte(result)) }))
	defer srv.Close()
	e := New(Config{APIKey: "k", SecretKey: "s", ZaloOAID: "o", ZNSTemplate: "t"})
	e.baseURL = srv.URL + "/"
	if err := e.SendCode(context.Background(), "0901234567", "123456"); err != nil {
		t.Fatal(err)
	}
	result = `{"CodeResult":"99"}`
	if err := e.SendCode(context.Background(), "0901234567", "123456"); err == nil {
		t.Fatal("a refused message must be an error")
	}
}
