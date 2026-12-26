package catalog

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

// Every buyer-facing query that filters live products and approved shops must also filter moderation.
func TestPublicProductQueriesHideUnmoderated(t *testing.T) {
	files := []string{
		"product_repository.go", "../aisearch/repository.go", "../order/repository.go",
		"../community/repository.go", "../seller/repository.go",
	}
	live := regexp.MustCompile(`(p\.is_active = TRUE AND \(s\.approval_status|AND p\.is_active AND EXISTS|AND is_active AND EXISTS|AND is_active = TRUE)`)
	for _, f := range files {
		src, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		lines := strings.Split(string(src), "\n")
		found := 0
		for i, line := range lines {
			if live.MatchString(line) {
				found++
				if !strings.Contains(line, "moderation_status = 'APPROVED'") {
					t.Errorf("%s:%d shows products without moderation filter", f, i+1)
				}
			}
		}
		if found == 0 {
			t.Errorf("%s: no public product query matched, update this guard", f)
		}
	}
}

func TestModerationDecision(t *testing.T) {
	for d, ok := range map[ModerationDecision]bool{
		{Status: "APPROVED"}: true, {Status: "REJECTED", Reason: "sai ảnh"}: true,
		{Status: "REJECTED", Reason: "  "}: false, {Status: "PENDING"}: false,
	} {
		if (d.validate() == nil) != ok {
			t.Errorf("%+v", d)
		}
	}
}
