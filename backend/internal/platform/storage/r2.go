package storage

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"
)

// R2Client uploads images and videos to Cloudflare R2 using AWS Signature V4.
type R2Client struct {
	AccountID       string
	AccessKeyID     string
	SecretAccessKey string
	BucketName      string
	PublicBaseURL   string
	HTTPClient      *http.Client
}

// NewR2Client creates a Cloudflare R2 S3-compatible uploader.
func NewR2Client(accountID, accessKey, secretKey, bucket, publicBaseURL string) *R2Client {
	return &R2Client{
		AccountID:       strings.TrimSpace(accountID),
		AccessKeyID:     strings.TrimSpace(accessKey),
		SecretAccessKey: strings.TrimSpace(secretKey),
		BucketName:      strings.TrimSpace(bucket),
		PublicBaseURL:   strings.TrimRight(strings.TrimSpace(publicBaseURL), "/"),
		HTTPClient:      &http.Client{Timeout: 60 * time.Second},
	}
}

// IsConfigured reports whether all required Cloudflare R2 credentials exist.
func (c *R2Client) IsConfigured() bool {
	return c != nil && c.AccountID != "" && c.AccessKeyID != "" && c.SecretAccessKey != "" && c.BucketName != ""
}

// UploadObject uploads image or video bytes directly to Cloudflare R2 and returns the public URL.
func (c *R2Client) UploadObject(ctx context.Context, r io.Reader, objectKey, contentType string) (string, error) {
	if !c.IsConfigured() {
		return "", fmt.Errorf("cloudflare r2 is not configured")
	}

	payload, err := io.ReadAll(r)
	if err != nil {
		return "", fmt.Errorf("read object payload: %w", err)
	}

	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	host := fmt.Sprintf("%s.r2.cloudflarestorage.com", c.AccountID)
	canonicalURI := "/" + path.Join(c.BucketName, objectKey)
	payloadHash := sha256Hex(payload)

	canonicalHeaders := fmt.Sprintf("content-type:%s\nhost:%s\nx-amz-content-sha256:%s\nx-amz-date:%s\n",
		contentType, host, payloadHash, amzDate)
	signedHeaders := "content-type;host;x-amz-content-sha256;x-amz-date"
	canonicalRequest := strings.Join([]string{
		http.MethodPut,
		canonicalURI,
		"",
		canonicalHeaders,
		signedHeaders,
		payloadHash,
	}, "\n")

	credentialScope := fmt.Sprintf("%s/auto/s3/aws4_request", dateStamp)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	signingKey := deriveSigningKey(c.SecretAccessKey, dateStamp, "auto", "s3")
	signature := hex.EncodeToString(hmacSHA256(signingKey, stringToSign))
	authHeader := fmt.Sprintf("AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		c.AccessKeyID, credentialScope, signedHeaders, signature)

	endpoint := fmt.Sprintf("https://%s%s", host, canonicalURI)
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, endpoint, bytes.NewReader(payload))
	if err != nil {
		return "", fmt.Errorf("create r2 put request: %w", err)
	}
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("x-amz-content-sha256", payloadHash)
	req.Header.Set("x-amz-date", amzDate)
	req.Header.Set("Authorization", authHeader)

	resp, err := c.HTTPClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("execute r2 put: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		errBody, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return "", fmt.Errorf("r2 upload failed (%d): %s", resp.StatusCode, string(errBody))
	}

	return c.PublicURL(objectKey), nil
}

// PresignPutObject generates a short-lived signed PUT URL for direct browser video uploads.
func (c *R2Client) PresignPutObject(objectKey, contentType string, ttl time.Duration) (string, string, error) {
	if !c.IsConfigured() {
		return "", "", fmt.Errorf("cloudflare r2 is not configured")
	}
	if ttl <= 0 {
		ttl = 10 * time.Minute
	}

	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	host := fmt.Sprintf("%s.r2.cloudflarestorage.com", c.AccountID)
	canonicalURI := "/" + path.Join(c.BucketName, objectKey)
	credentialScope := fmt.Sprintf("%s/auto/s3/aws4_request", dateStamp)

	q := url.Values{}
	q.Set("X-Amz-Algorithm", "AWS4-HMAC-SHA256")
	q.Set("X-Amz-Credential", fmt.Sprintf("%s/%s", c.AccessKeyID, credentialScope))
	q.Set("X-Amz-Date", amzDate)
	q.Set("X-Amz-Expires", fmt.Sprintf("%d", int(ttl.Seconds())))
	q.Set("X-Amz-SignedHeaders", "content-type;host")
	canonicalQuery := q.Encode()

	canonicalHeaders := fmt.Sprintf("content-type:%s\nhost:%s\n", contentType, host)
	canonicalRequest := strings.Join([]string{
		http.MethodPut,
		canonicalURI,
		canonicalQuery,
		canonicalHeaders,
		"content-type;host",
		"UNSIGNED-PAYLOAD",
	}, "\n")

	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	signingKey := deriveSigningKey(c.SecretAccessKey, dateStamp, "auto", "s3")
	signature := hex.EncodeToString(hmacSHA256(signingKey, stringToSign))
	presignedURL := fmt.Sprintf("https://%s%s?%s&X-Amz-Signature=%s", host, canonicalURI, canonicalQuery, signature)

	return presignedURL, c.PublicURL(objectKey), nil
}

// ObjectKeyFromURL extracts the R2 object key if rawURL points to this R2 bucket.
func (c *R2Client) ObjectKeyFromURL(rawURL string) string {
	clean := strings.TrimSpace(rawURL)
	if clean == "" {
		return ""
	}
	if c.PublicBaseURL != "" {
		prefix := strings.TrimRight(c.PublicBaseURL, "/") + "/"
		if strings.HasPrefix(clean, prefix) {
			return strings.TrimLeft(strings.TrimPrefix(clean, prefix), "/")
		}
	}
	directPrefix := fmt.Sprintf("https://%s.r2.cloudflarestorage.com/%s/", c.AccountID, c.BucketName)
	if strings.HasPrefix(clean, directPrefix) {
		return strings.TrimLeft(strings.TrimPrefix(clean, directPrefix), "/")
	}
	return ""
}

// DeleteObject removes an object from Cloudflare R2 by key.
func (c *R2Client) DeleteObject(ctx context.Context, objectKey string) error {
	if !c.IsConfigured() || strings.TrimSpace(objectKey) == "" {
		return nil
	}

	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	host := fmt.Sprintf("%s.r2.cloudflarestorage.com", c.AccountID)
	canonicalURI := "/" + path.Join(c.BucketName, objectKey)
	payloadHash := sha256Hex(nil)

	canonicalHeaders := fmt.Sprintf("host:%s\nx-amz-content-sha256:%s\nx-amz-date:%s\n",
		host, payloadHash, amzDate)
	signedHeaders := "host;x-amz-content-sha256;x-amz-date"
	canonicalRequest := strings.Join([]string{
		http.MethodDelete,
		canonicalURI,
		"",
		canonicalHeaders,
		signedHeaders,
		payloadHash,
	}, "\n")

	credentialScope := fmt.Sprintf("%s/auto/s3/aws4_request", dateStamp)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		credentialScope,
		sha256Hex([]byte(canonicalRequest)),
	}, "\n")

	signingKey := deriveSigningKey(c.SecretAccessKey, dateStamp, "auto", "s3")
	signature := hex.EncodeToString(hmacSHA256(signingKey, stringToSign))
	authHeader := fmt.Sprintf("AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		c.AccessKeyID, credentialScope, signedHeaders, signature)

	endpoint := fmt.Sprintf("https://%s%s", host, canonicalURI)
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, endpoint, nil)
	if err != nil {
		return fmt.Errorf("create r2 delete request: %w", err)
	}
	req.Header.Set("x-amz-content-sha256", payloadHash)
	req.Header.Set("x-amz-date", amzDate)
	req.Header.Set("Authorization", authHeader)

	resp, err := c.HTTPClient.Do(req)
	if err != nil {
		return fmt.Errorf("execute r2 delete: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 && resp.StatusCode != http.StatusNotFound {
		errBody, _ := io.ReadAll(io.LimitReader(resp.Body, 1024))
		return fmt.Errorf("r2 delete failed (%d): %s", resp.StatusCode, string(errBody))
	}
	return nil
}

// DeleteByURL deletes an R2 object if rawURL belongs to the configured bucket.
func (c *R2Client) DeleteByURL(ctx context.Context, rawURL string) error {
	if !c.IsConfigured() {
		return nil
	}
	key := c.ObjectKeyFromURL(rawURL)
	if key == "" {
		return nil
	}
	return c.DeleteObject(ctx, key)
}

// PublicURL resolves the public CDN URL for an uploaded object key.
func (c *R2Client) PublicURL(objectKey string) string {
	if c.PublicBaseURL != "" {
		return fmt.Sprintf("%s/%s", c.PublicBaseURL, strings.TrimLeft(objectKey, "/"))
	}
	return fmt.Sprintf("https://%s.r2.cloudflarestorage.com/%s/%s", c.AccountID, c.BucketName, strings.TrimLeft(objectKey, "/"))
}

func sha256Hex(b []byte) string {
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

func hmacSHA256(key []byte, data string) []byte {
	mac := hmac.New(sha256.New, key)
	_, _ = mac.Write([]byte(data))
	return mac.Sum(nil)
}

func deriveSigningKey(secret, dateStamp, region, service string) []byte {
	kDate := hmacSHA256([]byte("AWS4"+secret), dateStamp)
	kRegion := hmacSHA256(kDate, region)
	kService := hmacSHA256(kRegion, service)
	return hmacSHA256(kService, "aws4_request")
}
