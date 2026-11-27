package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/modules/b2b"
	"autoparts-backend/internal/modules/catalog"
	"autoparts-backend/internal/modules/community"
	"autoparts-backend/internal/modules/identity"
	"autoparts-backend/internal/modules/order"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/config"
	"autoparts-backend/internal/platform/db"
	"autoparts-backend/internal/platform/httpx"
	platformredis "autoparts-backend/internal/platform/redis"
	"autoparts-backend/internal/platform/storage"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
)

// main initializes dependencies, wires clean architecture modules, and manages graceful shutdown.
func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	cfg, err := config.Load()
	if err != nil {
		slog.Error("failed to load configuration", "error", err)
		os.Exit(1)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := db.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		slog.Error("failed to connect to database", "error", err)
		os.Exit(1)
	}
	defer pool.Close()
	slog.Info("connected to postgresql successfully")

	var redisClient *platformredis.Client
	if cfg.RedisURL != "" {
		var err error
		redisClient, err = platformredis.NewClient(cfg.RedisURL)
		if err != nil {
			slog.Warn("redis unavailable, running in direct database pass-through mode", "error", err, "url", cfg.RedisURL)
		} else {
			defer redisClient.Close()
			slog.Info("connected to redis cache successfully", "url", cfg.RedisURL)
			httpx.SetRedisClient(redisClient)
		}
	}

	auditRepo := audit.NewRepository(pool)
	auditSvc := audit.NewService(auditRepo)
	auditHandler := audit.NewHandler(auditSvc)

	identityRepo := identity.NewRepository(pool)
	identitySvc := identity.NewService(identityRepo, cfg.JWTSecret, cfg.RefreshSecret)
	identityHandler := identity.NewHandler(identitySvc, cfg.Environment, auditSvc)

	catalogRepo := catalog.NewRepository(pool)
	catalogSvc := catalog.NewService(catalogRepo, redisClient)
	catalogHandler := catalog.NewHandler(catalogSvc, auditSvc)

	orderRepo := order.NewRepository(pool)
	orderSvc := order.NewService(orderRepo, redisClient, auditSvc)
	orderHandler := order.NewHandler(orderSvc)

	b2bRepo := b2b.NewRepository(pool)
	b2bSvc := b2b.NewService(b2bRepo, redisClient)
	b2bHandler := b2b.NewHandler(b2bSvc, auditSvc)

	r2Client := storage.NewR2Client(cfg.R2AccountID, cfg.R2AccessKeyID, cfg.R2SecretAccessKey, cfg.R2BucketName, cfg.R2PublicBaseURL)
	cloudinaryClient := storage.NewCloudinaryClient(cfg.CloudinaryCloudName, cfg.CloudinaryAPIKey, cfg.CloudinaryAPISecret, cfg.CloudinaryUploadPreset)
	mediaHandler := storage.NewMediaHandler(r2Client, cloudinaryClient, auditSvc)

	communityRepo := community.NewRepository(pool)
	communityHandler := community.NewHandler(communityRepo, auditSvc)

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(httpx.RequestLogger)
	r.Use(httpx.Cors)
	r.Use(httpx.ETag)

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		httpx.JSON(w, http.StatusOK, map[string]string{
			"status":  "online",
			"service": "autoparts-backend",
		})
	})

	authMiddleware := authz.RequireAuth(cfg.JWTSecret)
	optionalAuth := authz.OptionalAuth(cfg.JWTSecret)

	r.Route("/api/v1", func(api chi.Router) {
		catalogHandler.RegisterRoutes(api, authMiddleware)
		orderHandler.RegisterRoutes(api, authMiddleware)
		communityHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		api.Route("/auth", func(auth chi.Router) {
			identityHandler.RegisterRoutes(auth, authMiddleware)
		})
		api.Route("/admin", func(admin chi.Router) {
			admin.Route("/auth", func(adminAuth chi.Router) {
				identityHandler.RegisterAdminRoutes(adminAuth, authMiddleware)
			})
			identityHandler.RegisterAdminUserRoutes(admin, authMiddleware)
			orderHandler.RegisterAdminRoutes(admin, authMiddleware)
			auditHandler.RegisterAdminRoutes(admin, authMiddleware)
			mediaHandler.RegisterAdminRoutes(admin, authMiddleware)
			communityHandler.RegisterAdminRoutes(admin, authMiddleware)
			admin.Group(func(b2bGroup chi.Router) {
				b2bGroup.Use(authMiddleware)
				b2bHandler.RegisterRoutes(b2bGroup)
			})
		})
	})

	server := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           r,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		slog.Info("server listening", "port", cfg.Port, "env", cfg.Environment)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("server stopped unexpectedly", "error", err)
		}
	}()

	<-ctx.Done()
	slog.Info("shutting down server gracefully...")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := server.Shutdown(shutdownCtx); err != nil {
		slog.Error("forced shutdown", "error", err)
	}
	slog.Info("server stopped cleanly")
}
