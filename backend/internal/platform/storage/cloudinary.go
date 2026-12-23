package storage

import (
	"bytes"
	"context"
	"crypto/sha1"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"
)

// CloudinaryClient uploads images to Cloudinary using signed or preset uploads.
type CloudinaryClient struct {
	CloudName    string
	APIKey       string
	APISecret    string
	UploadPreset string
	HTTPClient   *http.Client
}

// NewCloudinaryClient creates a Cloudinary uploader from runtime config.
func NewCloudinaryClient(cloudName, apiKey, apiSecret, uploadPreset string) *CloudinaryClient {
	return &CloudinaryClient{
		CloudName:    strings.TrimSpace(cloudName),
		APIKey:       strings.TrimSpace(apiKey),
		APISecret:    strings.TrimSpace(apiSecret),
		UploadPreset: strings.TrimSpace(uploadPreset),
		HTTPClient:   &http.Client{Timeout: 20 * time.Second},
	}
}

// IsConfigured reports whether Cloudinary credentials are present.
func (c *CloudinaryClient) IsConfigured() bool {
	if c == nil || c.CloudName == "" {
		return false
	}
	return (c.APIKey != "" && c.APISecret != "") || c.UploadPreset != ""
}

// UploadImage uploads a multipart image file to Cloudinary and returns its secure URL.
func (c *CloudinaryClient) UploadImage(ctx context.Context, file io.Reader, filename string, folder string) (string, error) {
	if !c.IsConfigured() {
		return "", fmt.Errorf("cloudinary is not configured")
	}

	var body bytes.Buffer
	writer := multipart.NewWriter(&body)

	part, err := writer.CreateFormFile("file", filename)
	if err != nil {
		return "", fmt.Errorf("create multipart file: %w", err)
	}
	if _, err := io.Copy(part, file); err != nil {
		return "", fmt.Errorf("copy image bytes: %w", err)
	}

	if folder == "" {
		folder = "autoparts"
	}

	if c.APIKey != "" && c.APISecret != "" {
		timestamp := strconv.FormatInt(time.Now().Unix(), 10)
		params := map[string]string{
			"folder":    folder,
			"timestamp": timestamp,
		}
		signature := signCloudinaryParams(params, c.APISecret)
		_ = writer.WriteField("api_key", c.APIKey)
		_ = writer.WriteField("timestamp", timestamp)
		_ = writer.WriteField("folder", folder)
		_ = writer.WriteField("signature", signature)
	} else {
		_ = writer.WriteField("upload_preset", c.UploadPreset)
		_ = writer.WriteField("folder", folder)
	}

	if err := writer.Close(); err != nil {
		return "", fmt.Errorf("close multipart writer: %w", err)
	}

	endpoint := fmt.Sprintf("https://api.cloudinary.com/v1_1/%s/image/upload", c.CloudName)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, &body)
	if err != nil {
		return "", fmt.Errorf("build cloudinary request: %w", err)
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())

	resp, err := c.HTTPClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("execute cloudinary upload: %w", err)
	}
	defer resp.Body.Close()

	var payload struct {
		SecureURL string `json:"secure_url"`
		Error     *struct {
			Message string `json:"message"`
		} `json:"error"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&payload); err != nil {
		return "", fmt.Errorf("decode cloudinary response: %w", err)
	}
	if resp.StatusCode >= 400 {
		msg := "upload failed"
		if payload.Error != nil && payload.Error.Message != "" {
			msg = payload.Error.Message
		}
		return "", fmt.Errorf("cloudinary error: %s", msg)
	}
	return payload.SecureURL, nil
}

func signCloudinaryParams(params map[string]string, secret string) string {
	keys := make([]string, 0, len(params))
	for k := range params {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, fmt.Sprintf("%s=%s", k, params[k]))
	}
	raw := strings.Join(parts, "&") + secret
	sum := sha1.Sum([]byte(raw))
	return hex.EncodeToString(sum[:])
}
