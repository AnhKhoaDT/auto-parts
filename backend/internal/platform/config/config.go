package config

import (
	"cmp"
	"fmt"
	"os"
	"strconv"
	"strings"

	"autoparts-backend/internal/platform/otpsms"

	"github.com/joho/godotenv"
)

// Config holds runtime configuration parsed strictly from environment variables.
type Config struct {
	DatabaseURL             string
	RedisURL                string
	Port                    string
	JWTSecret               string
	RefreshSecret           string
	Environment             string
	TrustedProxies          []string
	EnableB2BWholesale      bool
	EnableSellerMarketplace bool
	EnableMultiPartyChat    bool
	EnableAISearch          bool
	AIProvider              string
	AIModel                 string
	GeminiAPIKey            string
	OpenAIAPIKey            string
	DailyAIBudgetUSD        float64
	CloudinaryCloudName     string
	CloudinaryAPIKey        string
	CloudinaryAPISecret     string
	CloudinaryUploadPreset  string
	R2AccountID             string
	R2AccessKeyID           string
	R2SecretAccessKey       string
	R2BucketName            string
	R2PublicBaseURL         string
	SMTPHost                string
	SMTPPort                string
	SMTPUser                string
	SMTPPass                string
	SMTPFrom                string
	SellerPortalURL         string
	ESMS                    otpsms.Config
}

func envBool(key string, fallback bool) bool {
	val := strings.TrimSpace(strings.ToLower(os.Getenv(key)))
	switch val {
	case "true", "1", "yes":
		return true
	case "false", "0", "no":
		return false
	default:
		return fallback
	}
}

func envFloat(key string, fallback float64) float64 {
	val := strings.TrimSpace(os.Getenv(key))
	if val == "" {
		return fallback
	}
	parsed, err := strconv.ParseFloat(val, 64)
	if err != nil || parsed < 0 {
		return fallback
	}
	return parsed
}

func envList(key string) []string {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return nil
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if trimmed := strings.TrimSpace(p); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func allSet(keys ...string) bool {
	for _, k := range keys {
		if strings.TrimSpace(os.Getenv(k)) == "" {
			return false
		}
	}
	return true
}

// firstMissingService names the unconfigured dependency, or "" when mail and storage are ready.
func firstMissingService() string {
	if !allSet("SMTP_HOST", "SMTP_USER", "SMTP_PASS") {
		return "SMTP_HOST, SMTP_USER and SMTP_PASS"
	}
	r2 := allSet("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_BASE_URL")
	cloudinary := allSet("CLOUDINARY_CLOUD_NAME") && (allSet("CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET") || allSet("CLOUDINARY_UPLOAD_PRESET"))
	if !r2 && !cloudinary {
		return "R2_* or CLOUDINARY_* storage"
	}
	return ""
}

// Load loads environment variables with fail-fast validation on missing keys.
func Load() (*Config, error) {
	_ = godotenv.Load()

	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		return nil, fmt.Errorf("config: DATABASE_URL is required")
	}

	jwtSecret := os.Getenv("JWT_SECRET")
	if len(jwtSecret) < 32 {
		return nil, fmt.Errorf("config: JWT_SECRET must be at least 32 characters")
	}

	refreshSecret := os.Getenv("REFRESH_SECRET")
	if len(refreshSecret) < 32 {
		return nil, fmt.Errorf("config: REFRESH_SECRET must be at least 32 characters")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	// Fail closed: a server without ENVIRONMENT must not behave like a dev machine.
	env := os.Getenv("ENVIRONMENT")
	if env == "" {
		env = "production"
	}

	redisURL := os.Getenv("REDIS_URL")
	if redisURL == "" {
		redisURL = "redis://localhost:6379"
	}

	smtpPort := os.Getenv("SMTP_PORT")
	if smtpPort == "" {
		smtpPort = "587"
	}

	aiProvider := strings.TrimSpace(strings.ToLower(os.Getenv("AI_PROVIDER")))
	if aiProvider == "" {
		aiProvider = "gemini"
	}
	aiModel := strings.TrimSpace(os.Getenv("AI_MODEL"))
	if aiModel == "" {
		aiModel = "gemini-2.5-flash-lite"
	}

	// Without these a live shop silently loses OTP mail and uploads.
	if env != "development" {
		if missing := firstMissingService(); missing != "" {
			return nil, fmt.Errorf("config: %s is required outside development", missing)
		}
	}

	return &Config{
		DatabaseURL:             dbURL,
		RedisURL:                redisURL,
		Port:                    port,
		JWTSecret:               jwtSecret,
		RefreshSecret:           refreshSecret,
		Environment:             env,
		TrustedProxies:          envList("TRUSTED_PROXIES"),
		EnableB2BWholesale:      envBool("ENABLE_B2B_WHOLESALE", false),
		EnableSellerMarketplace: envBool("ENABLE_SELLER_MARKETPLACE", true),
		EnableMultiPartyChat:    envBool("ENABLE_MULTI_PARTY_CHAT", true),
		EnableAISearch:          envBool("ENABLE_AI_SEARCH", true),
		AIProvider:              aiProvider,
		AIModel:                 aiModel,
		GeminiAPIKey:            strings.TrimSpace(os.Getenv("GEMINI_API_KEY")),
		OpenAIAPIKey:            strings.TrimSpace(os.Getenv("OPENAI_API_KEY")),
		DailyAIBudgetUSD:        envFloat("DAILY_AI_BUDGET_USD", 2.0),
		CloudinaryCloudName:     os.Getenv("CLOUDINARY_CLOUD_NAME"),
		CloudinaryAPIKey:        os.Getenv("CLOUDINARY_API_KEY"),
		CloudinaryAPISecret:     os.Getenv("CLOUDINARY_API_SECRET"),
		CloudinaryUploadPreset:  os.Getenv("CLOUDINARY_UPLOAD_PRESET"),
		R2AccountID:             os.Getenv("R2_ACCOUNT_ID"),
		R2AccessKeyID:           os.Getenv("R2_ACCESS_KEY_ID"),
		R2SecretAccessKey:       os.Getenv("R2_SECRET_ACCESS_KEY"),
		R2BucketName:            os.Getenv("R2_BUCKET_NAME"),
		R2PublicBaseURL:         os.Getenv("R2_PUBLIC_BASE_URL"),
		SMTPHost:                os.Getenv("SMTP_HOST"),
		SMTPPort:                smtpPort,
		SMTPUser:                os.Getenv("SMTP_USER"),
		SMTPPass:                os.Getenv("SMTP_PASS"),
		SMTPFrom:                os.Getenv("SMTP_FROM"),
		SellerPortalURL:         cmp.Or(os.Getenv("SELLER_PORTAL_URL"), "http://localhost:3001"),
		ESMS: otpsms.Config{
			Channel:     os.Getenv("OTP_CHANNEL"), // empty means zns
			APIKey:      os.Getenv("ESMS_API_KEY"),
			SecretKey:   os.Getenv("ESMS_SECRET_KEY"),
			Brandname:   os.Getenv("ESMS_BRANDNAME"),
			SMSTemplate: os.Getenv("ESMS_SMS_TEMPLATE"),
			ZaloOAID:    os.Getenv("ESMS_ZALO_OAID"),
			ZNSTemplate: os.Getenv("ESMS_ZNS_TEMPLATE_ID"),
		},
	}, nil
}
