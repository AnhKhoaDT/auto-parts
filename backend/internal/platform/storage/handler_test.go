package storage

import (
	"bytes"
	"io"
	"testing"
)

type bytesMultipartFile struct {
	*bytes.Reader
}

func (bytesMultipartFile) Close() error { return nil }

func TestSanitizeFolder(t *testing.T) {
	cases := []struct {
		raw     string
		want    string
		wantErr bool
	}{
		{"", "autoparts", false},
		{"products/2026", "products/2026", false},
		{"/sellers/abc-123/", "sellers/abc-123", false},
		{"../secrets", "", true},
		{"products/../../etc", "", true},
		{"bad folder!", "", true},
	}
	for _, tc := range cases {
		got, err := SanitizeFolder(tc.raw, "autoparts")
		if tc.wantErr && err == nil {
			t.Fatalf("SanitizeFolder(%q) expected error, got %q", tc.raw, got)
		}
		if !tc.wantErr && (err != nil || got != tc.want) {
			t.Fatalf("SanitizeFolder(%q) = (%q, %v), want (%q, nil)", tc.raw, got, err, tc.want)
		}
	}
}

func TestDetectMediaType(t *testing.T) {
	pngBytes := append([]byte{0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}, make([]byte, 24)...)
	reader, ct, kind, err := DetectMediaType(bytesMultipartFile{bytes.NewReader(pngBytes)})
	if err != nil {
		t.Fatalf("expected valid PNG, got error: %v", err)
	}
	if ct != "image/png" || kind != "image" {
		t.Fatalf("unexpected detection: %s / %s", ct, kind)
	}
	rewound, _ := io.ReadAll(reader)
	if !bytes.Equal(rewound, pngBytes) {
		t.Fatalf("reader did not preserve full content")
	}

	fakeHTML := []byte("<html><script>alert(1)</script></html>")
	if _, _, _, err := DetectMediaType(bytesMultipartFile{bytes.NewReader(fakeHTML)}); err == nil {
		t.Fatalf("expected fake HTML upload to be rejected")
	}
}
