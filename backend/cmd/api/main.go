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
	"autoparts-backend/internal/platform/otpsms"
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
	sms := otpsms.New(cfg.ESMS)
	if sms != nil {
		identitySvc.SetSMS(sms)
	} else {
		slog.Warn("eSMS is not configured; phone activation stays hidden and off")
	}
	smtpMailer := mailer.NewSMTPMailer(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPUser, cfg.SMTPPass, cfg.SMTPFrom)
	identityHandler.SetMailer(smtpMailer)

	catalogRepo := catalog.NewRepository(pool)
	catalogSvc := catalog.NewService(catalogRepo, redisClient)
	catalogHandler := catalog.NewHandler(catalogSvc, auditSvc)
	catalogHandler.SetSMSAvailable(sms != nil)

	orderRepo := order.NewRepository(pool)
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
	quoteHandler := quote.NewHandler(quoteSvc, auditSvc)

	var notifySvc *notify.Service
	sellerRepo := seller.NewRepository(pool)
	sellerSvc := seller.NewService(sellerRepo, auditSvc)
	sellerSvc.SetMailer(smtpMailer, cfg.SellerPortalURL)
	// Without SMTP nobody could receive the link, so sign-up stays open there.
	if smtpMailer.IsConfigured() {
		identitySvc.SetEmailVerification(smtpMailer.SendEmailVerification, cfg.WebBaseURL)
		sellerSvc.SetNewAccountHook(func(ctx context.Context, email string) error {
			_, err := identitySvc.RequireVerification(ctx, email)
			return err
		})
	}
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
	orderSvc.SetStatusChangedHook(func(ctx context.Context, code, actor string) {
		audience := authz.AudienceAdmin
		switch actor {
		case "SELLER":
			audience = authz.AudienceSeller
		case "SYSTEM", "USER":
			audience = authz.AudienceWeb
		}
		notifySvc.OrderStatusChanged(ctx, code, audience)
	})
	orderSvc.SetTransferReportedHook(notifySvc.TransferReported)
	sellerSvc.SetOrderTransition(func(ctx context.Context, sellerID uuid.UUID, code, status, reason string) error {
		err := orderSvc.Transition(ctx, order.Transition{Code: code, Status: status, Actor: "SELLER", Note: reason, SellerID: &sellerID})
		switch {
		case errors.Is(err, order.ErrOrderNotFound):
			return seller.ErrNotFound
		case errors.Is(err, order.ErrInvalidTransition), errors.Is(err, order.ErrInvalidStatus):
			return seller.ErrInvalidStatus
		}
		return err
	})
	quoteSvc.SetRepliedHook(notifySvc.QuoteReplied)
	sellerHandler := seller.NewHandler(sellerSvc)
	verificationHandler := seller.NewVerificationHandler(sellerRepo)
	catalogSvc.SetSubmitGate(func(ctx context.Context, shopID uuid.UUID) error {
		err := sellerSvc.CanSubmitProducts(ctx, shopID)
		if errors.Is(err, seller.ErrUnverified) {
			return catalog.ErrSellerUnverified
		}
		return err
	})

	var llmClient aisearch.LLMClient
	if cfg.GeminiAPIKey != "" {
		llmClient = aisearch.NewGeminiClient(cfg.GeminiAPIKey, cfg.AIModel)
	}
	aiSearchRepo := aisearch.NewRepository(pool)
	aiSearchSvc := aisearch.NewService(func(ctx context.Context) bool {
		settings, err := catalogSvc.GetSiteSettings(ctx)
		return err == nil && settings.FeatureFlags["ai_search"]
	}, aiSearchRepo, llmClient, redisClient, cfg.DailyAIBudgetUSD)
	aiSearchHandler := aisearch.NewHandler(aiSearchSvc)

	orderSvc.SetOrderCreatedHook(func(ctx context.Context, userID uuid.UUID, o *order.Order) {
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
		if err := warrantySvc.CancelForOrder(ctx, orderID); err != nil {
			slog.Error("void warranties", "order_id", orderID, "error", err)
		}
	})
	orderSvc.SetOrderCompletedHook(func(ctx context.Context, orderID uuid.UUID) {
		if err := warrantySvc.CreateForOrder(ctx, orderID); err != nil {
			slog.Error("create warranties", "order_id", orderID, "error", err)
		}
	})

	warrantySvc.SetHub(chatSvc.Hub())

	chatHandler.SetImageUploader(mediaHandler.UploadChatImage)
	if base := strings.TrimRight(cfg.R2PublicBaseURL, "/"); base != "" {
		chatSvc.SetImagePrefix(base + "/chat/")
		communityHandler.SetImagePrefixes(base+"/chat/", base+"/sellers/")
	}

	communityHandler.SetForumEnabled(func(ctx context.Context) (bool, error) {
		settings, err := catalogSvc.GetSiteSettings(ctx)
		if err != nil {
			return false, err
		}
		return settings.FeatureFlags["forum"], nil
	})
	identitySvc.SetAccountDeletion(accountDeletion(pool))
	sellerSvc.SetConsentRecorder(identitySvc.RecordConsent)

	// Routes are always mounted and each request reads the admin switch, so no restart is needed.
	feature := func(key string) func(http.Handler) http.Handler {
		return httpx.RequireFeature(func(ctx context.Context) (bool, error) {
			settings, err := catalogSvc.GetSiteSettings(ctx)
			if err != nil {
				return false, err
			}
			return settings.FeatureFlags[key], nil
		})
	}

	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(httpx.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(httpx.RequestLogger)
	r.Use(httpx.Cors(cfg.Environment == "development"))
	r.Use(httpx.SecurityHeaders(cfg.Environment == "production"))
	httpx.SetClientIPHeaders(strings.Split(os.Getenv("CLIENT_IP_HEADERS"), ","))
	r.Use(httpx.GlobalRateLimit(300, time.Minute))
	r.Use(httpx.ETag)

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		httpx.JSON(w, http.StatusOK, map[string]string{
			"status":  "online",
			"service": "autoparts-backend",
		})
	})

	// Every signed-in route passes through here, so the activation switch is enforced once.
	activation := authz.RequireActivation(func(ctx context.Context) (bool, error) {
		settings, err := catalogSvc.GetSiteSettings(ctx)
		if err != nil {
			return false, err
		}
		return sms != nil && settings.FeatureFlags["sms_activation"], nil
	}, identitySvc.Activated)
	requireAuth, optional := authz.RequireAuth(cfg.JWTSecret), authz.OptionalAuth(cfg.JWTSecret)
	live := authz.RequireLiveAccount(func(ctx context.Context, id uuid.UUID) (string, bool, error) {
		u, err := identitySvc.GetUserByID(ctx, id)
		if errors.Is(err, identity.ErrUserNotFound) {
			return "", false, nil
		}
		if err != nil {
			return "", false, err
		}
		return string(u.Role), u.IsActive, nil
	})
	authMiddleware := func(next http.Handler) http.Handler { return requireAuth(live(activation(next))) }
	optionalAuth := func(next http.Handler) http.Handler { return optional(live(activation(next))) }

	r.Route("/api/v1", func(api chi.Router) {
		catalogHandler.RegisterRoutes(api, authMiddleware)
		review.NewHandler(reviewSvc, auditSvc).RegisterRoutes(api, authMiddleware)
		notifyHandler.RegisterRoutes(api, "/notifications", authMiddleware)
		notifyHandler.RegisterRoutes(api, "/seller/notifications", authMiddleware)
		orderHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		communityHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		communityHandler.RegisterMemberRoutes(api, authMiddleware, mediaHandler.UploadChatImage)
		chatHandler.RegisterRoutes(api, authMiddleware)
		warrantyHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		api.With(authMiddleware, httpx.RateLimit(10, time.Minute)).Post("/warranties/upload", mediaHandler.UploadCustomerProof)
		quoteHandler.RegisterRoutes(api, authMiddleware, optionalAuth)
		aiSearchHandler.RegisterRoutes(api, optionalAuth)
		identityHandler.SetShopStatus(sellerSvc.ApprovalStatus)
		api.Route("/seller/auth", func(sa chi.Router) {
			identityHandler.RegisterSellerAuthRoutes(sa, authMiddleware)
		})
		sellerHandler.RegisterPublicRoutes(api, authMiddleware)
		verificationHandler.RegisterOwnerRoutes(api, authMiddleware)
		auditHandler.RegisterOwnRoute(api, "/seller/activity", authMiddleware)
		sellerHandler.RegisterSellerPortalRoutes(api, authMiddleware, mediaHandler.UploadSellerMedia)
		// The admin screens, reused by the Seller Center and limited to the signed-in shop.
		api.Route("/seller/manage", func(manage chi.Router) {
			manage.Use(authMiddleware, authz.RequireApprovedSeller(sellerSvc.LookupApprovedSellerID))
			catalogHandler.RegisterSellerRoutes(manage)
			warrantyHandler.RegisterSellerRoutes(manage)
			review.NewHandler(reviewSvc, auditSvc).RegisterSellerRoutes(manage)
			communityHandler.RegisterSellerRoutes(manage)
			manage.Post("/upload", mediaHandler.UploadSellerMedia)
		})
		chatHandler.RegisterSellerRoutes(api, authMiddleware, sellerSvc.LookupApprovedSellerID)
		api.Group(func(b2bUser chi.Router) {
			b2bUser.Use(feature("b2b_garage"), authMiddleware)
			b2bHandler.RegisterCustomerRoutes(b2bUser)
		})
		api.Route("/auth", func(auth chi.Router) {
			identityHandler.RegisterRoutes(auth, authMiddleware)
			auditHandler.RegisterOwnRoute(auth, "/activity", authMiddleware)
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
			verificationHandler.RegisterAdminRoutes(admin, authMiddleware)
			review.NewHandler(reviewSvc, auditSvc).RegisterAdminRoutes(admin, authMiddleware)
			admin.Group(func(b2bGroup chi.Router) {
				b2bGroup.Use(feature("b2b_garage"), authMiddleware)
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
