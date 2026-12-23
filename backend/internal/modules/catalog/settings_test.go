package catalog

import (
	"encoding/json"
	"testing"
)

// TestDefaultFallbackSettings validates the fallback data structure when database row is absent.
func TestDefaultFallbackSettings(t *testing.T) {
	settings := defaultFallbackSettings()
	if settings == nil {
		t.Fatal("expected non-nil fallback settings")
	}

	if settings.Hotline == "" || settings.CompanyName == "" {
		t.Errorf("missing crucial fallback fields: %+v", settings)
	}

	if len(settings.CustomerSupportLinks) == 0 {
		t.Error("expected default customer support links in fallback")
	}

	if len(settings.AboutLinks) == 0 {
		t.Error("expected default about us links in fallback")
	}

	if len(settings.ValueProps) != 4 {
		t.Errorf("expected 4 value props, got %d", len(settings.ValueProps))
	}
}

// TestFooterLinksJSONRoundtrip ensures footer link serialization preserves titles and urls.
func TestFooterLinksJSONRoundtrip(t *testing.T) {
	links := []FooterLinkItem{
		{Title: "Chính sách bảo hành", URL: "/bao-hanh"},
		{Title: "Tra cứu số VIN", URL: "#"},
	}

	bytes, err := json.Marshal(links)
	if err != nil {
		t.Fatalf("failed to marshal links: %v", err)
	}

	var unmarshaled []FooterLinkItem
	if err := json.Unmarshal(bytes, &unmarshaled); err != nil {
		t.Fatalf("failed to unmarshal links: %v", err)
	}

	if len(unmarshaled) != 2 || unmarshaled[0].Title != links[0].Title {
		t.Fatalf("mismatched unmarshaled links: %+v", unmarshaled)
	}
}
