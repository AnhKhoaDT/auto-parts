package aisearch

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// LLMClient abstracts LLM providers so Gemini/OpenAI/Claude can be swapped easily.
type LLMClient interface {
	ModelName() string
	Recommend(ctx context.Context, prompt string) (*LLMRecommendation, LLMUsage, error)
}

// GeminiClient calls Google Gemini generateContent REST API with JSON output.
type GeminiClient struct {
	apiKey     string
	model      string
	httpClient *http.Client
}

// NewGeminiClient creates a GeminiClient if apiKey is configured.
func NewGeminiClient(apiKey, model string) *GeminiClient {
	if strings.TrimSpace(model) == "" {
		model = "gemini-2.5-flash-lite"
	}
	return &GeminiClient{
		apiKey: strings.TrimSpace(apiKey),
		model:  strings.TrimSpace(model),
		httpClient: &http.Client{
			Timeout: 12 * time.Second,
		},
	}
}

func (g *GeminiClient) ModelName() string {
	return g.model
}

func (g *GeminiClient) Recommend(ctx context.Context, prompt string) (*LLMRecommendation, LLMUsage, error) {
	if g == nil || g.apiKey == "" {
		return nil, LLMUsage{}, fmt.Errorf("gemini api key is not configured")
	}
	endpoint := fmt.Sprintf("https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent", url.PathEscape(g.model))
	body := map[string]any{
		"contents": []map[string]any{
			{"parts": []map[string]string{{"text": prompt}}},
		},
		"generationConfig": map[string]any{
			"responseMimeType": "application/json",
			"temperature":      0.1,
		},
	}
	payload, err := json.Marshal(body)
	if err != nil {
		return nil, LLMUsage{}, fmt.Errorf("marshal gemini request: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return nil, LLMUsage{}, fmt.Errorf("build gemini request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", g.apiKey)

	resp, err := g.httpClient.Do(req)
	if err != nil {
		return nil, LLMUsage{}, fmt.Errorf("call gemini api: %w", err)
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, LLMUsage{}, fmt.Errorf("read gemini response: %w", err)
	}
	if resp.StatusCode >= 400 {
		return nil, LLMUsage{}, fmt.Errorf("gemini returned status %d", resp.StatusCode)
	}

	var parsed struct {
		Candidates []struct {
			Content struct {
				Parts []struct {
					Text string `json:"text"`
				} `json:"parts"`
			} `json:"content"`
		} `json:"candidates"`
		UsageMetadata struct {
			PromptTokenCount        int `json:"promptTokenCount"`
			CachedContentTokenCount int `json:"cachedContentTokenCount"`
			CandidatesTokenCount    int `json:"candidatesTokenCount"`
		} `json:"usageMetadata"`
	}
	if err := json.Unmarshal(respBytes, &parsed); err != nil {
		return nil, LLMUsage{}, fmt.Errorf("decode gemini envelope: %w", err)
	}
	if len(parsed.Candidates) == 0 || len(parsed.Candidates[0].Content.Parts) == 0 {
		return nil, LLMUsage{}, fmt.Errorf("gemini returned empty candidate")
	}

	var rec LLMRecommendation
	rawText := parsed.Candidates[0].Content.Parts[0].Text
	if err := json.Unmarshal([]byte(rawText), &rec); err != nil {
		return nil, LLMUsage{}, fmt.Errorf("decode recommendation json: %w", err)
	}

	u := parsed.UsageMetadata
	// Approximate Flash-Lite pricing ($0.10/1M input, $0.01/1M cached, $0.40/1M output).
	cost := float64(u.PromptTokenCount-u.CachedContentTokenCount)*0.0000001 +
		float64(u.CachedContentTokenCount)*0.00000001 +
		float64(u.CandidatesTokenCount)*0.0000004
	if cost < 0 {
		cost = 0
	}
	return &rec, LLMUsage{
		PromptTokens: u.PromptTokenCount,
		CachedTokens: u.CachedContentTokenCount,
		OutputTokens: u.CandidatesTokenCount,
		CostUSD:      cost,
	}, nil
}
