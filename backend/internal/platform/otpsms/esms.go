// Package otpsms sends one-time codes through eSMS, over SMS brandname or Zalo ZNS.
package otpsms

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// Config holds the account keys and the pre-approved template of the chosen channel.
type Config struct {
	Channel     string // "sms", otherwise Zalo ZNS
	APIKey      string
	SecretKey   string
	Brandname   string
	SMSTemplate string // must match the registered text; {code} is replaced
	ZaloOAID    string
	ZNSTemplate string // ZNS template id whose parameter is named otp
}

// ESMS is the eSMS adapter.
type ESMS struct {
	cfg     Config
	baseURL string
	client  *http.Client
}

// New returns nil when the chosen channel is not fully configured.
func New(cfg Config) *ESMS {
	ready := cfg.APIKey != "" && cfg.SecretKey != ""
	switch cfg.Channel {
	case "sms":
		ready = ready && cfg.Brandname != "" && strings.Contains(cfg.SMSTemplate, "{code}")
	case "", "zns":
		ready = ready && cfg.ZaloOAID != "" && cfg.ZNSTemplate != ""
	default:
		ready = false
	}
	if !ready {
		return nil
	}
	return &ESMS{cfg: cfg, baseURL: "https://rest.esms.vn/MainService.svc/json/", client: &http.Client{Timeout: 10 * time.Second}}
}

// SendCode delivers the code to a 0xxxxxxxxx number; success means eSMS accepted it.
func (e *ESMS) SendCode(ctx context.Context, phone, code string) error {
	endpoint, body := e.request(phone, code)
	raw, err := json.Marshal(body)
	if err != nil {
		return fmt.Errorf("encode otp request: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, e.baseURL+endpoint, bytes.NewReader(raw))
	if err != nil {
		return fmt.Errorf("build otp request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := e.client.Do(req)
	if err != nil {
		return fmt.Errorf("call esms: %w", err)
	}
	defer func() { _ = res.Body.Close() }()
	var out struct {
		CodeResult string `json:"CodeResult"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 16<<10)).Decode(&out); err != nil {
		return fmt.Errorf("decode esms response (status %d): %w", res.StatusCode, err)
	}
	if out.CodeResult != "100" {
		return fmt.Errorf("esms refused the message: code %q", out.CodeResult)
	}
	return nil
}

func (e *ESMS) request(phone, code string) (string, map[string]any) {
	body := map[string]any{"ApiKey": e.cfg.APIKey, "SecretKey": e.cfg.SecretKey, "Phone": phone}
	if e.cfg.Channel != "sms" {
		body["OAID"] = e.cfg.ZaloOAID
		body["TempID"] = e.cfg.ZNSTemplate
		body["TempData"] = map[string]string{"otp": code}
		return "SendZaloMessage_V6/", body
	}
	body["Brandname"] = e.cfg.Brandname
	body["SmsType"] = "2" // customer care
	body["Content"] = strings.ReplaceAll(e.cfg.SMSTemplate, "{code}", code)
	return "SendMultipleMessage_V4_post_json/", body
}
