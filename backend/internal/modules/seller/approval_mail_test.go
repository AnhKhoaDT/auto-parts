package seller

import (
	"strings"
	"testing"
)

func TestApprovalMail(t *testing.T) {
	_, body := approvalMail("<b>Shop</b>", StatusApproved, "a@b.test", "https://admin.test/", "")
	for _, want := range []string{"https://admin.test/seller/dang-nhap", "https://admin.test/seller/quen-mat-khau", "a@b.test", "&lt;b&gt;Shop"} {
		if !strings.Contains(body, want) {
			t.Errorf("approved mail lacks %q", want)
		}
	}
	if _, rejected := approvalMail("Shop", StatusRejected, "a@b.test", "https://admin.test", "why"); strings.Contains(rejected, "dang-nhap") {
		t.Error("rejected mail must not offer the login link")
	}
}
