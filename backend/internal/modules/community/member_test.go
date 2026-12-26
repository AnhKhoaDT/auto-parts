package community

import "testing"

func TestValidPostAcceptsOnlyStoredImages(t *testing.T) {
	h := &Handler{imagePrefixes: []string{"https://cdn.test/chat/"}}
	in := MemberPostInput{Title: "Thay má phanh", Content: "Kinh nghiệm thay má phanh Vios", Category: "KY_THUAT", ImageURLs: []string{"https://cdn.test/chat/a.png"}}
	if !h.validPost(&in) {
		t.Fatal("a stored image must be accepted")
	}
	in.ImageURLs = []string{"https://evil.test/track.png"}
	if h.validPost(&in) {
		t.Fatal("an outside image must be rejected")
	}
	in.ImageURLs, in.Category = nil, "ADMIN_ONLY"
	if h.validPost(&in) {
		t.Fatal("an unknown category must be rejected")
	}
}
