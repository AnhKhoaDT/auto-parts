package catalog

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

var (
	ErrProductNotFound = errors.New("product not found")
	ErrVehicleNotFound = errors.New("vehicle not found")
	// ErrNotFound marks a taxonomy, banner or tier row that does not exist.
	ErrNotFound = errors.New("record not found")
)

// Repository encapsulates database operations for automotive catalog and garage.
type Repository interface {
	ListCategories(ctx context.Context) ([]Category, error)
	ListAllCategories(ctx context.Context) ([]Category, error)
	CreateCategory(ctx context.Context, in CreateCategoryInput) (*Category, error)
	UpdateCategory(ctx context.Context, id uuid.UUID, in UpdateCategoryInput) (*Category, error)
	DeleteCategory(ctx context.Context, id uuid.UUID) error
	ListBrands(ctx context.Context) ([]Brand, error)
	CreateBrand(ctx context.Context, in CreateBrandInput) (*Brand, error)
	UpdateBrand(ctx context.Context, id uuid.UUID, in UpdateBrandInput) (*Brand, error)
	DeleteBrand(ctx context.Context, id uuid.UUID) error
	ListVehicles(ctx context.Context, make string) ([]Vehicle, error)
	CreateVehicle(ctx context.Context, in CreateVehicleInput) (*Vehicle, error)
	UpdateVehicle(ctx context.Context, id uuid.UUID, in UpdateVehicleInput) (*Vehicle, error)
	DeleteVehicle(ctx context.Context, id uuid.UUID) error
	ListProducts(ctx context.Context, filter ProductFilter) ([]Product, error)
	ListAdminProducts(ctx context.Context, filter AdminProductFilter) (*PaginatedProducts, error)
	CreateProduct(ctx context.Context, in CreateProductInput) (*Product, error)
	BulkImportProducts(ctx context.Context, rows []ImportProductRow, dryRun bool) (*ImportProductsResult, error)
	UpdateProduct(ctx context.Context, id uuid.UUID, in UpdateProductInput) (*Product, error)
	AdjustProductStock(ctx context.Context, id uuid.UUID, in AdjustStockInput) (*Product, error)
	DeleteProduct(ctx context.Context, id uuid.UUID) error
	ListProductTiers(ctx context.Context, productID uuid.UUID) ([]ProductTier, error)
	CreateProductTier(ctx context.Context, productID uuid.UUID, in UpsertProductTierInput) (*ProductTier, error)
	UpdateProductTier(ctx context.Context, tierID uuid.UUID, in UpsertProductTierInput) (*ProductTier, error)
	DeleteProductTier(ctx context.Context, tierID uuid.UUID) error
	ListFitmentMatrix(ctx context.Context, search string, page, limit int) (*PaginatedFitment, error)
	UpsertCompatibility(ctx context.Context, productID uuid.UUID, in UpsertCompatibilityInput) error
	DeleteCompatibility(ctx context.Context, productID, vehicleID uuid.UUID) error
	GetProductByID(ctx context.Context, id uuid.UUID) (*Product, error)
	GetProductBySlug(ctx context.Context, slug string) (*ProductDetail, error)
	ListRelatedProducts(ctx context.Context, categoryID uuid.UUID, excludeID uuid.UUID, limit int) ([]Product, error)
	ListUserVehicles(ctx context.Context, userID uuid.UUID) ([]UserVehicle, error)
	CreateUserVehicle(ctx context.Context, uv *UserVehicle) error
	DeleteUserVehicle(ctx context.Context, id, userID uuid.UUID) error
	SetDefaultUserVehicle(ctx context.Context, id, userID uuid.UUID) error

	// Maintenance milestones and customer service logs
	GetMilestones(ctx context.Context, make, model string) ([]MaintenanceMilestone, error)
	CreateMilestone(ctx context.Context, in MaintenanceMilestone) (*MaintenanceMilestone, error)
	UpdateMilestone(ctx context.Context, in MaintenanceMilestone) (*MaintenanceMilestone, error)
	DeleteMilestone(ctx context.Context, id uuid.UUID) error
	GetServiceLogs(ctx context.Context, userID uuid.UUID, vehicleID string) ([]VehicleServiceLog, error)
	CreateServiceLog(ctx context.Context, userID uuid.UUID, in CreateServiceLogInput) (*VehicleServiceLog, error)
	DeleteServiceLog(ctx context.Context, userID uuid.UUID, logID uuid.UUID) error

	// Marketing promotional banners
	ListActiveBanners(ctx context.Context) ([]MarketingBanner, error)
	ListAllBanners(ctx context.Context) ([]MarketingBanner, error)
	CreateBanner(ctx context.Context, in CreateBannerInput) (*MarketingBanner, error)
	UpdateBanner(ctx context.Context, id uuid.UUID, in UpdateBannerInput) (*MarketingBanner, error)
	DeleteBanner(ctx context.Context, id uuid.UUID) error

	GetAnyProductByID(ctx context.Context, id uuid.UUID) (*Product, error)
	ListPendingProducts(ctx context.Context) ([]ModerationItem, error)
	ModerateProduct(ctx context.Context, id uuid.UUID, d ModerationDecision) error

	// Website CMS and site settings
	GetSiteSettings(ctx context.Context) (*SiteSettings, error)
	UpdateSiteSettings(ctx context.Context, in UpdateSiteSettingsInput) (*SiteSettings, error)
}

type pgRepo struct {
	pool *pgxpool.Pool
}

// NewRepository constructs a catalog repository backed by PostgreSQL connection pool.
func NewRepository(pool *pgxpool.Pool) Repository {
	return &pgRepo{pool: pool}
}
