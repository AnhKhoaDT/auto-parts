package config

import "testing"

func TestFirstMissingService(t *testing.T) {
	for _, k := range []string{"SMTP_HOST", "SMTP_USER", "SMTP_PASS", "R2_ACCOUNT_ID", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_UPLOAD_PRESET"} {
		t.Setenv(k, "")
	}
	if firstMissingService() == "" {
		t.Fatal("expected missing SMTP")
	}
	for _, k := range []string{"SMTP_HOST", "SMTP_USER", "SMTP_PASS"} {
		t.Setenv(k, "x")
	}
	if firstMissingService() == "" {
		t.Fatal("expected missing storage")
	}
	t.Setenv("CLOUDINARY_CLOUD_NAME", "x")
	t.Setenv("CLOUDINARY_UPLOAD_PRESET", "x")
	if got := firstMissingService(); got != "" {
		t.Fatalf("expected ready, got %q", got)
	}
}
