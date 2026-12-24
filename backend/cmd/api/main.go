package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"autoparts-backend/internal/modules/aisearch"
	"autoparts-backend/internal/modules/audit"
	"autoparts-backend/internal/modules/b2b"
	"autoparts-backend/internal/modules/catalog"
	"autoparts-backend/internal/modules/chat"
	"autoparts-backend/internal/modules/community"
	"autoparts-backend/internal/modules/identity"
	"autoparts-backend/internal/modules/notify"
	"autoparts-backend/internal/modules/order"
	"autoparts-backend/internal/modules/quote"
	"autoparts-backend/internal/modules/review"
	"autoparts-backend/internal/modules/seller"
	"autoparts-backend/internal/modules/warranty"
	"autoparts-backend/internal/platform/authz"
	"autoparts-backend/internal/platform/config"
	"autoparts-backend/internal/platform/db"
	"autoparts-backend/internal/platform/httpx"
	"autoparts-backend/internal/platform/mailer"
	platformredis "autoparts-backend/internal/platform/redis"
	"autoparts-backend/internal/platform/storage"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"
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
	httpx.SetTrustedProxies(cfg.TrustedProxies)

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
	smtpMailer := mailer.NewSMTPMailer(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser, cfg.SMTPPass, cfg.SMTPFrom)
	identityHandler.SetMailer(smtpMailer)

	catalogRepo := catalog.NewRepository(pool)
	catalogSvc := catalog.NewService(catalogRepo, redisClient)
	catalogHandler := catalog.NewHandler(catalogSvc, auditSvc)

	orderRepo := order.NewRepository(pool)
	orderRepo.SetB2BWholesaleEnabled(cfg.EnableB2BWholesale)
	orderSvc := order.NewService(orderRepo, redisClient, auditSvc)
	orderSvc.StartExpirySweeper(ctx)
	orderHandler := order.NewHandler(orderSvc)

	b2bRepo := b2b.NewRepository(pool)
	b2bSvc := b2b.NewService(b2bRepo, redisClient)
	b2bHandler := b2b.NewHandler(b2bSvc, auditSvc)

	r2Client := storage.NewR2Client(cfg.R2AccountID, cfg.R2AccessKeyID, cfg.R2SecretAccessKey, cfg.R2BucketName, cfg.R2PublicBaseURL)
	catalogSvc.SetMediaDeleter(r2Client)
	cloudinaryClient := storage.NewCloudinaryClient(cfg.CloudinaryCloudName, cfg.CloudinaryAPIKey, cfg.CloudinaryAPISecret, cfg.CloudinaryUploadPreset)
	mediaHandler := storage.NewMediaHandler(r2Client, cloudinaryClient, auditSvc)

	communityRepo := community.NewRepository(pool)
	communityHandler := community.NewHandler(communityRepo, auditSvc)

	chatRepo := chat.NewRepository(pool)
	chatSvc := chat.NewService(chatRepo)
	chatHandler := chat.NewHandler(chatSvc)

	warrantyRepo := warranty.NewRepository(pool)
	warrantySvc := warranty.NewService(warrantyRepo, auditSvc)
	warrantyHandler := warranty.NewHandler(warrantySvc)

	quoteRepo := quote.NewRepository(pool)
	quoteSvc := quote.NewService(quoteRepo, r2Client, cloudinaryClient)
	quoteHandler := quote.NewHandler(quoteSvc)

	var notifySvc *notify.Service
	sellerRepo := seller.NewRepository(pool)
	sellerSvc := seller.NewService(sellerRepo, auditSvc)
	sellerSvc.SetMailer(smtpMailer)
	sellerSvc.SetEventHook(func(ctx context.Context, eventType string, s *seller.Seller) {
		var uid uuid.UUID
		if s.UserID != nil {
			uid = *s.UserID
		}
		var title, msg string
		switch eventType {
		case "APPLIED":
			title = "Hồ sơ đăng ký bán hàng mới"
			msg = s.ShopName + " vừa gửi hồ sơ mở gian hàng, đang chờ duyệt."
		case "STATUS_CHANGED":
			title = "Cập nhật trạng thái gian hàng"
			msg = s.ShopName + " đã chuyển sang trạng thái: " + s.ApprovalStatus
		case "DELETED":
			title = "Gian hàng đã bị xóa"
			msg = s.ShopName + " đã bị xóa khỏi hệ thống."
		default:
			return
		}
		_, _ = pool.Exec(ctx,
			`INSERT INTO admin_notifications (type, title, message, link_tab) VALUES ('seller', $1, $2, 'sellers')`,
			title, msg,
		)
		chatSvc.Hub().PublishSellerUpdate(uid, s.ID.String(), s.ShopName, s.ApprovalStatus, msg)
		if eventType == "STATUS_CHANGED" && notifySvc != nil {
			notifySvc.ShopStatusChanged(ctx, s.UserID, s.ID, s.ShopName, s.ApprovalStatus)
		}
	})
	notifySvc = notify.NewService(notify.NewRepository(pool), chatSvc.Hub())
	notifyHandler := notify.NewHandler(notifySvc)
	reviewSvc := review.NewService(review.NewRepository(pool))
	reviewSvc.SetCreatedHook(notifySvc.ReviewCreated)
	orderSvc.SetStatusChangedHook(func(ctx context.Context, code string) {
		notifySvc.OrderStatusChanged(ctx, code, authz.AudienceAdmin)
	})
	sellerSvc.SetOrderStatusHook(func(ctx context.Context, code string) {
		notifySvc.OrderStatusChanged(ctx, code, authz.AudienceSeller)
	})
	sellerHandler := seller.NewHandler(sellerSvc)

	var llmClient aisearch.LLMClient
	if cfg.GeminiAPIKey != "" {
		llmClient = aisearch.NewGeminiClient(cfg.GeminiAPIKey, cfg.AIModel)
	}
	aiSearchRepo := aisearch.NewRepository(pool)
	aiSearchSvc := aisearch.NewService(cfg.EnableAISearch, aiSearchRepo, llmClient, redisClient, cfg.DailyAIBudgetUSD)
	aiSearchHandler := aisearch.NewHandler(aiSearchSvc)

	orderSvc.SetOrderCreatedHook(func(ctx context.Context, userID uuid.UUID, o *order.Order) {
		_ = warrantySvc.CreateForOrder(ctx, o.ID)
		notifySvc.OrderCreated(ctx, o.OrderCode)
		if userID != uuid.Nil {
			_ = chatSvc.SendOrderCardToSeller(ctx, userID, o.SellerID, chat.OrderSnapshot{
				OrderCode:     o.OrderCode,
				TotalAmount:   o.TotalAmount,
				Status:        o.Status,
				PaymentMethod: o.PaymentMethod,
				ItemsCount:    len(o.Items),
				CreatedAt:     o.CreatedAt.Format(time.RFC3339),
			})
		}
	})

	orderSvc.SetOrderCancelledHook(func(ctx context.Context, orderID uuid.UUID) {
		_ = warrantySvc.CancelForOrder(ctx, orderID)
	})

	warrantySvc.SetHub(chatSvc.Hub())

	chatHandler.SetImageUploader(mediaHandler.UploadChatImage)
	if base := strings.TrimRight(cfg.R2PublicBaseURL, "/"); base != "" {
		chatSvc.SetImagePrefix(base + "/chat/")
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.Recoverer)
	r.Use(httpx.RequestLogger)
	r.Use(httpx.Cors)
	r.Use(httpx.SecurityHeaders(cfg.Environment == "production"))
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
		review.NewHandler(reviewSvc).RegisterRoutes(api, authMiddleware)
		notifyHandler.RegisterRoutes(api, "/notifications", authMiddleware)
		notifyHandler.RegisterRoutes(api, "/seller/notifications", authMiddleware)
		orderHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		communityHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		chatHandler.RegisterRoutes(api, authMiddleware)
		warrantyHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		api.With(authMiddleware, httpx.RateLimit(10, time.Minute)).Post("/warranties/upload", mediaHandler.UploadCustomerProof)
		quoteHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		aiSearchHandler.RegisterRoutes(api, optionalAuth)
		if cfg.EnableSellerMarketplace {
			identityHandler.SetShopStatus(sellerSvc.ApprovalStatus)
			api.Route("/seller/auth", func(sa chi.Router) {
				identityHandler.RegisterSellerAuthRoutes(sa, authMiddleware)
			})
			sellerHandler.RegisterPublicRoutes(api, authMiddleware)
			sellerHandler.RegisterSellerPortalRoutes(api, authMiddleware, mediaHandler.UploadSellerMedia)
			// The admin screens, reused by the Seller Center and limited to the signed-in shop.
			api.Route("/seller/manage", func(manage chi.Router) {
				manage.Use(authMiddleware, authz.RequireApprovedSeller(sellerSvc.LookupApprovedSellerID))
				catalogHandler.RegisterSellerRoutes(manage)
				warrantyHandler.RegisterSellerRoutes(manage)
				review.NewHandler(reviewSvc).RegisterSellerRoutes(manage)
				manage.Post("/upload", mediaHandler.UploadSellerMedia)
			})
			if cfg.EnableMultiPartyChat {
				chatHandler.RegisterSellerRoutes(api, authMiddleware, sellerSvc.LookupApprovedSellerID)
			}
		}
		if cfg.EnableB2BWholesale {
			api.Group(func(b2bUser chi.Router) {
				b2bUser.Use(authMiddleware)
				b2bHandler.RegisterCustomerRoutes(b2bUser)
			})
		}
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
			chatHandler.RegisterAdminRoutes(admin, authMiddleware)
			warrantyHandler.RegisterAdminRoutes(admin, authMiddleware)
			quoteHandler.RegisterAdminRoutes(admin, authMiddleware)
			sellerHandler.RegisterAdminRoutes(admin, authMiddleware)
			review.NewHandler(reviewSvc).RegisterAdminRoutes(admin, authMiddleware)
			if cfg.EnableB2BWholesale {
				admin.Group(func(b2bGroup chi.Router) {
					b2bGroup.Use(authMiddleware)
					b2bHandler.RegisterRoutes(b2bGroup)
				})
			}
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
