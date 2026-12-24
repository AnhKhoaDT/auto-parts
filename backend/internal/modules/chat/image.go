package chat

import (
	"errors"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"
)

const maxImages = 10

var errInvalidMessage = errors.New("invalid message content")

// SetImagePrefix limits message images to files this API stored; empty disables images.
func (s *Service) SetImagePrefix(prefix string) {
	s.imagePrefix = prefix
}

// normalize trims a message and accepts text, an uploaded image, or both.
func (s *Service) normalize(in *SendMessageInput) error {
	in.Content = strings.TrimSpace(in.Content)
	if utf8.RuneCountInString(in.Content) > maxMessageRunes {
		return errInvalidMessage
	}
	if len(in.ImageURLs) == 0 {
		if in.Content == "" {
			return errInvalidMessage
		}
		return nil
	}
	if s.imagePrefix == "" || len(in.ImageURLs) > maxImages {
		return errInvalidMessage
	}
	for _, url := range in.ImageURLs {
		if !strings.HasPrefix(url, s.imagePrefix) || len(url) > 500 {
			return errInvalidMessage
		}
	}
	return nil
}

// SetImageUploader mounts the upload endpoint inside each portal's chat routes.
func (h *Handler) SetImageUploader(upload http.HandlerFunc) {
	h.upload = upload
}

// previewText is the one-line summary of a message; the camera mark needs no translation.
func previewText(content string, images int) string {
	preview := strings.TrimSpace(content)
	if images > 1 {
		preview = strings.TrimSpace(fmt.Sprintf("📷×%d %s", images, preview))
	} else if images == 1 {
		preview = strings.TrimSpace("📷 " + preview)
	}
	if runes := []rune(preview); len(runes) > 80 {
		return string(runes[:80]) + "..."
	}
	return preview
}
