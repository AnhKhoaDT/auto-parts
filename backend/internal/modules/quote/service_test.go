package quote

import (
	"bytes"
	"context"
	"errors"
	"mime/multipart"
	"net/http/httptest"
	"testing"
)

func TestCreateQuoteRejectsDisguisedFile(t *testing.T) {
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	part, err := w.CreateFormFile("images", "photo.jpg")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := part.Write([]byte("<html><script>alert(1)</script></html>")); err != nil {
		t.Fatal(err)
	}
	if err := w.Close(); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("POST", "/quotes", &body)
	req.Header.Set("Content-Type", w.FormDataContentType())
	if err := req.ParseMultipartForm(1 << 20); err != nil {
		t.Fatal(err)
	}

	in := CreateQuoteInput{GarageName: "Gara A", Phone: "0901234567", PartList: "brake pads"}
	_, err = NewService(nil, nil, nil).CreateQuoteRequest(context.Background(), in, req.MultipartForm.File["images"], nil)
	if !errors.Is(err, ErrUnsupportedImage) {
		t.Fatalf("got %v", err)
	}
}
