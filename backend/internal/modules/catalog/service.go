package catalog

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
)

var (
	ErrInvalidVehicleData = errors.New("make, model, year, and engine are required")
)

// Service defines domain use cases for catalog browsing and garage management.
type Service interface {
	Owns(ctx context.Context, kind string, id, shop uuid.UUID) bool
	GetCategories(ctx context.Context) ([]Category, error)
	GetAdminCategories(ctx context.Context) ([]Category, error)
	CreateCategory(ctx context.Context, in CreateCategoryInput) (*Category, error)
	UpdateCategory(ctx context.Context, id uuid.UUID, in UpdateCategoryInput) (*Category, error)
	DeleteCategory(ctx context.Context, id uuid.UUID) error
	GetBrands(ctx context.Context) ([]Brand, error)
	CreateBrand(ctx context.Context, in CreateBrandInput) (*Brand, error)
	UpdateBrand(ctx context.Context, id uuid.UUID, in UpdateBrandInput) (*Brand, error)
	DeleteBrand(ctx context.Context, id uuid.UUID) error
	GetVehicles(ctx context.Context, make string) ([]Vehicle, error)
	CreateVehicle(ctx context.Context, in CreateVehicleInput) (*Vehicle, error)
	UpdateVehicle(ctx context.Context, id uuid.UUID, in UpdateVehicleInput) (*Vehicle, error)
	DeleteVehicle(ctx context.Context, id uuid.UUID) error
	GetProducts(ctx context.Context, filter ProductFilter) ([]Product, error)
	GetAdminProducts(ctx context.Context, filter AdminProductFilter) (*PaginatedProducts, error)
	CreateProduct(ctx context.Context, in CreateProductInput) (*Product, error)
	BulkImportProducts(ctx context.Context, rows []ImportProductRow, dryRun bool) (*ImportProductsResult, error)
	UpdateProduct(ctx context.Context, id uuid.UUID, in UpdateProductInput) (*Product, error)
	AdjustProductStock(ctx context.Context, id uuid.UUID, in AdjustStockInput) (*Product, error)
	DeleteProduct(ctx context.Context, id uuid.UUID) error
	ListProductTiers(ctx context.Context, productID uuid.UUID) ([]ProductTier, error)
	CreateProductTier(ctx context.Context, productID uuid.UUID, in UpsertProductTierInput) (*ProductTier, error)
	UpdateProductTier(ctx context.Context, tierID uuid.UUID, in UpsertProductTierInput) (*ProductTier, error)
	DeleteProductTier(ctx context.Context, tierID uuid.UUID) error
	GetFitmentMatrix(ctx context.Context, search string, page, limit int) (*PaginatedFitment, error)
	UpsertCompatibility(ctx context.Context, productID uuid.UUID, in UpsertCompatibilityInput) error
	DeleteCompatibility(ctx context.Context, productID, vehicleID uuid.UUID) error
	GetProduct(ctx context.Context, id uuid.UUID) (*Product, error)
	GetProductDetail(ctx context.Context, slug string) (*ProductDetail, error)
	GetRelatedProducts(ctx context.Context, categoryID uuid.UUID, excludeID uuid.UUID) ([]Product, error)
	GetUserVehicles(ctx context.Context, userID uuid.UUID) ([]UserVehicle, error)
	AddUserVehicle(ctx context.Context, userID uuid.UUID, in CreateUserVehicleInput) (*UserVehicle, error)
	RemoveUserVehicle(ctx context.Context, id, userID uuid.UUID) error
	MarkDefaultVehicle(ctx context.Context, id, userID uuid.UUID) error

	// Maintenance operations
	GetMaintenanceMilestones(ctx context.Context, make, model string) ([]MaintenanceMilestone, error)
	CreateMaintenanceMilestone(ctx context.Context, in MaintenanceMilestone) (*MaintenanceMilestone, error)
	UpdateMaintenanceMilestone(ctx context.Context, in MaintenanceMilestone) (*MaintenanceMilestone, error)
	DeleteMaintenanceMilestone(ctx context.Context, id uuid.UUID) error
	GetServiceLogs(ctx context.Context, userID uuid.UUID, vehicleID string) ([]VehicleServiceLog, error)
	AddServiceLog(ctx context.Context, userID uuid.UUID, in CreateServiceLogInput) (*VehicleServiceLog, error)
	RemoveServiceLog(ctx context.Context, userID uuid.UUID, logID uuid.UUID) error

	// Marketing banner operations
	GetActiveBanners(ctx context.Context) ([]MarketingBanner, error)
	GetAllBanners(ctx context.Context) ([]MarketingBanner, error)
	CreateBanner(ctx context.Context, in CreateBannerInput) (*MarketingBanner, error)
	UpdateBanner(ctx context.Context, id uuid.UUID, in UpdateBannerInput) (*MarketingBanner, error)
	DeleteBanner(ctx context.Context, id uuid.UUID) error

	ListPendingProducts(ctx context.Context) ([]ModerationItem, error)
	ModerateProduct(ctx context.Context, id uuid.UUID, d ModerationDecision) error
	SetSubmitGate(gate func(context.Context, uuid.UUID) error)

	// Website CMS settings
	GetSiteSettings(ctx context.Context) (*SiteSettings, error)
	UpdateSiteSettings(ctx context.Context, in UpdateSiteSettingsInput) (*SiteSettings, error)

	// Homepage unified overview
	GetHomeOverview(ctx context.Context) (*HomeOverview, error)

	SetMediaDeleter(d MediaDeleter)
}

// MediaDeleter removes obsolete uploaded media objects when replaced or deleted.
type MediaDeleter interface {
	DeleteByURL(ctx context.Context, rawURL string) error
}

// mayDeleteMedia keeps a pasted link from removing another shop's file.
func mayDeleteMedia(rawURL string, owner uuid.UUID, shopRequest bool) bool {
	if strings.Contains(rawURL, "/sellers/") {
		return strings.Contains(rawURL, "/sellers/"+owner.String()+"/")
	}
	return !shopRequest
}

func (s *service) deleteOwnMedia(ctx context.Context, owner uuid.UUID, rawURL string) {
	if mayDeleteMedia(rawURL, owner, sellerScope(ctx) != nil) {
		_ = s.media.DeleteByURL(ctx, rawURL)
	}
}

// Cache defines Redis key-value caching contract for catalog services.
type Cache interface {
	GetJSON(ctx context.Context, key string, dest interface{}) (bool, error)
	SetJSON(ctx context.Context, key string, val interface{}, ttl time.Duration) error
	Del(ctx context.Context, keys ...string) error
	FlushPattern(ctx context.Context, pattern string) error
}

type service struct {
	repo       Repository
	cache      Cache
	submitGate func(context.Context, uuid.UUID) error
	media      MediaDeleter
}

// NewService instantiates a catalog domain service with repository and cache dependencies.
func NewService(repo Repository, cache Cache) Service {
	return &service{repo: repo, cache: cache}
}

// SetMediaDeleter attaches an optional object-storage cleaner for replaced media.
func (s *service) SetMediaDeleter(d MediaDeleter) {
	s.media = d
}

// GetCategories returns active automotive product categories.
func (s *service) GetCategories(ctx context.Context) ([]Category, error) {
	if s.cache != nil {
		var categories []Category
		if ok, _ := s.cache.GetJSON(ctx, "catalog:categories:active", &categories); ok {
			return categories, nil
		}
	}
	res, err := s.repo.ListCategories(ctx)
	if err == nil && s.cache != nil {
		_ = s.cache.SetJSON(ctx, "catalog:categories:active", res, 12*time.Hour)
	}
	return res, err
}

// GetAdminCategories returns all component categories for management.
func (s *service) GetAdminCategories(ctx context.Context) ([]Category, error) {
	if s.cache != nil && isPublic(ctx) {
		var categories []Category
		if ok, _ := s.cache.GetJSON(ctx, "catalog:categories:all", &categories); ok {
			return categories, nil
		}
	}
	res, err := s.repo.ListAllCategories(ctx)
	if err == nil && s.cache != nil && isPublic(ctx) {
		_ = s.cache.SetJSON(ctx, "catalog:categories:all", res, 12*time.Hour)
	}
	return res, err
}

// CreateCategory validates and saves a new automotive parts category.
func (s *service) CreateCategory(ctx context.Context, in CreateCategoryInput) (*Category, error) {
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, errors.New("category name is required")
	}
	if in.Slug == "" {
		in.Slug = strings.ToLower(strings.ReplaceAll(in.Name, " ", "-"))
	}
	res, err := s.repo.CreateCategory(ctx, in)
	err = mapTaxonomyDBError(err)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:categories:active", "catalog:categories:all")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// UpdateCategory modifies component category attributes.
func (s *service) UpdateCategory(ctx context.Context, id uuid.UUID, in UpdateCategoryInput) (*Category, error) {
	if in.Name != nil {
		trimmed := strings.TrimSpace(*in.Name)
		if trimmed == "" {
			return nil, errors.New("category name cannot be empty")
		}
		in.Name = &trimmed
	}
	res, err := s.repo.UpdateCategory(ctx, id, in)
	err = mapTaxonomyDBError(err)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:categories:active", "catalog:categories:all")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// DeleteCategory removes a category if no products reference it.
func (s *service) DeleteCategory(ctx context.Context, id uuid.UUID) error {
	err := s.repo.DeleteCategory(ctx, id)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:categories:active", "catalog:categories:all")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return err
}

// GetBrands returns all registered brands with Redis caching.
func (s *service) GetBrands(ctx context.Context) ([]Brand, error) {
	if s.cache != nil {
		var brands []Brand
		if ok, _ := s.cache.GetJSON(ctx, "catalog:brands:all", &brands); ok {
			return brands, nil
		}
	}
	res, err := s.repo.ListBrands(ctx)
	if err == nil && s.cache != nil {
		_ = s.cache.SetJSON(ctx, "catalog:brands:all", res, 12*time.Hour)
	}
	return res, err
}

// CreateBrand validates and registers an automotive manufacturer or parts brand.
func (s *service) CreateBrand(ctx context.Context, in CreateBrandInput) (*Brand, error) {
	in.Name = strings.TrimSpace(in.Name)
	if in.Name == "" {
		return nil, errors.New("brand name is required")
	}
	if in.Slug == "" {
		in.Slug = strings.ToLower(strings.ReplaceAll(in.Name, " ", "-"))
	}
	res, err := s.repo.CreateBrand(ctx, in)
	err = mapTaxonomyDBError(err)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:brands:all", "catalog:home:overview")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// UpdateBrand modifies attributes of an existing brand.
func (s *service) UpdateBrand(ctx context.Context, id uuid.UUID, in UpdateBrandInput) (*Brand, error) {
	if in.Name != nil {
		trimmed := strings.TrimSpace(*in.Name)
		if trimmed == "" {
			return nil, errors.New("brand name cannot be empty")
		}
		in.Name = &trimmed
	}
	res, err := s.repo.UpdateBrand(ctx, id, in)
	err = mapTaxonomyDBError(err)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:brands:all", "catalog:home:overview")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// DeleteBrand removes an automotive brand by identifier.
func (s *service) DeleteBrand(ctx context.Context, id uuid.UUID) error {
	err := s.repo.DeleteBrand(ctx, id)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:brands:all", "catalog:home:overview")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return err
}

// GetVehicles retrieves vehicle specifications filtered by manufacturer.
func (s *service) GetVehicles(ctx context.Context, make string) ([]Vehicle, error) {
	trimmed := strings.TrimSpace(make)
	cacheKey := fmt.Sprintf("catalog:vehicles:make:%s", strings.ToLower(trimmed))
	if s.cache != nil && isPublic(ctx) {
		var vehicles []Vehicle
		if ok, _ := s.cache.GetJSON(ctx, cacheKey, &vehicles); ok {
			return vehicles, nil
		}
	}
	res, err := s.repo.ListVehicles(ctx, trimmed)
	if err == nil && s.cache != nil && isPublic(ctx) {
		_ = s.cache.SetJSON(ctx, cacheKey, res, 24*time.Hour)
	}
	return res, err
}

// CreateVehicle validates and registers an automotive model specification.
func (s *service) CreateVehicle(ctx context.Context, in CreateVehicleInput) (*Vehicle, error) {
	in.Make = strings.TrimSpace(in.Make)
	in.Model = strings.TrimSpace(in.Model)
	in.Engine = strings.TrimSpace(in.Engine)
	if in.Make == "" || in.Model == "" || in.Engine == "" {
		return nil, errors.New("make, model, and engine are required")
	}
	maxYear := time.Now().Year() + 1
	if in.YearFrom < 1980 || in.YearFrom > maxYear || in.YearTo < in.YearFrom || in.YearTo > maxYear {
		return nil, fmt.Errorf("%w: years must satisfy 1980 <= year_from <= year_to <= %d", ErrInvalidVehicleData, maxYear)
	}
	res, err := s.repo.CreateVehicle(ctx, in)
	err = mapTaxonomyDBError(err)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:vehicles:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// UpdateVehicle modifies an existing vehicle specification.
func (s *service) UpdateVehicle(ctx context.Context, id uuid.UUID, in UpdateVehicleInput) (*Vehicle, error) {
	res, err := s.repo.UpdateVehicle(ctx, id, in)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:vehicles:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// DeleteVehicle removes a vehicle specification by ID.
func (s *service) DeleteVehicle(ctx context.Context, id uuid.UUID) error {
	err := s.repo.DeleteVehicle(ctx, id)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:vehicles:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return err
}

// GetProducts searches and returns spare parts based on automotive criteria.
func (s *service) GetProducts(ctx context.Context, filter ProductFilter) ([]Product, error) {
	return s.repo.ListProducts(ctx, filter)
}

// GetAdminProducts returns paginated (50/page) products for warehouse and shelf management.
func (s *service) GetAdminProducts(ctx context.Context, filter AdminProductFilter) (*PaginatedProducts, error) {
	return s.repo.ListAdminProducts(ctx, filter)
}

// CreateProduct validates and creates a new spare part SKU in PostgreSQL.
func (s *service) CreateProduct(ctx context.Context, in CreateProductInput) (*Product, error) {
	if !s.mayUse(ctx, "category", in.CategoryID) {
		return nil, ErrNotFound
	}
	if err := validateCreateProduct(&in); err != nil {
		return nil, err
	}
	if err := s.maySubmit(ctx); err != nil {
		return nil, err
	}
	res, err := s.repo.CreateProduct(ctx, in)
	err = mapProductDBError(err)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// UpdateProduct modifies product attributes, cleans up replaced R2 media, and invalidates cache.
func (s *service) UpdateProduct(ctx context.Context, id uuid.UUID, in UpdateProductInput) (*Product, error) {
	if in.CategoryID != nil && !s.mayUse(ctx, "category", *in.CategoryID) {
		return nil, ErrNotFound
	}
	if err := validateUpdateProduct(&in); err != nil {
		return nil, err
	}
	prev, _ := s.repo.GetAnyProductByID(ctx, id)
	res, err := s.repo.UpdateProduct(ctx, id, in)
	err = mapProductDBError(err)
	if err == nil {
		if prev != nil && s.media != nil {
			if prev.ImageURL != nil && *prev.ImageURL != "" && (res.ImageURL == nil || *res.ImageURL != *prev.ImageURL) {
				s.deleteOwnMedia(ctx, prev.SellerID, *prev.ImageURL)
			}
			if prev.VideoURL != nil && *prev.VideoURL != "" && (res.VideoURL == nil || *res.VideoURL != *prev.VideoURL) {
				s.deleteOwnMedia(ctx, prev.SellerID, *prev.VideoURL)
			}
		}
		if s.cache != nil {
			_ = s.cache.FlushPattern(ctx, "catalog:product:*")
			_ = s.cache.Del(ctx, "catalog:home:overview")
			_ = s.cache.FlushPattern(ctx, "etag:*")
		}
	}
	return res, err
}

// AdjustProductStock updates stock quantity and shelf bin location.
func (s *service) AdjustProductStock(ctx context.Context, id uuid.UUID, in AdjustStockInput) (*Product, error) {
	if err := validateAdjustStock(in); err != nil {
		return nil, err
	}
	res, err := s.repo.AdjustProductStock(ctx, id, in)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:product:*")
		_ = s.cache.Del(ctx, "catalog:home:overview")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// DeleteProduct deletes a spare part record from PostgreSQL and cleans up R2 media.
func (s *service) DeleteProduct(ctx context.Context, id uuid.UUID) error {
	prev, _ := s.repo.GetAnyProductByID(ctx, id)
	err := s.repo.DeleteProduct(ctx, id)
	if err == nil {
		if prev != nil && s.media != nil {
			if prev.ImageURL != nil && *prev.ImageURL != "" {
				s.deleteOwnMedia(ctx, prev.SellerID, *prev.ImageURL)
			}
			if prev.VideoURL != nil && *prev.VideoURL != "" {
				s.deleteOwnMedia(ctx, prev.SellerID, *prev.VideoURL)
			}
		}
		if s.cache != nil {
			_ = s.cache.FlushPattern(ctx, "catalog:product:*")
			_ = s.cache.Del(ctx, "catalog:home:overview")
			_ = s.cache.FlushPattern(ctx, "etag:*")
		}
	}
	return err
}

// ListProductTiers returns tiers for a product.
func (s *service) ListProductTiers(ctx context.Context, productID uuid.UUID) ([]ProductTier, error) {
	return s.repo.ListProductTiers(ctx, productID)
}

// CreateProductTier creates a tier and invalidates product caches.
func (s *service) CreateProductTier(ctx context.Context, productID uuid.UUID, in UpsertProductTierInput) (*ProductTier, error) {
	if err := validateTier(in); err != nil {
		return nil, err
	}
	res, err := s.repo.CreateProductTier(ctx, productID, in)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:product:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// UpdateProductTier updates a tier and invalidates product caches.
func (s *service) UpdateProductTier(ctx context.Context, tierID uuid.UUID, in UpsertProductTierInput) (*ProductTier, error) {
	if err := validateTier(in); err != nil {
		return nil, err
	}
	res, err := s.repo.UpdateProductTier(ctx, tierID, in)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:product:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// DeleteProductTier deletes a tier and invalidates product caches.
func (s *service) DeleteProductTier(ctx context.Context, tierID uuid.UUID) error {
	err := s.repo.DeleteProductTier(ctx, tierID)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:product:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return err
}

// GetFitmentMatrix returns paginated products with batch-loaded compatible vehicles.
func (s *service) GetFitmentMatrix(ctx context.Context, search string, page, limit int) (*PaginatedFitment, error) {
	return s.repo.ListFitmentMatrix(ctx, search, page, limit)
}

// UpsertCompatibility links a vehicle specification to a spare part.
func (s *service) UpsertCompatibility(ctx context.Context, productID uuid.UUID, in UpsertCompatibilityInput) error {
	if !s.mayUse(ctx, "vehicle", in.VehicleID) {
		return ErrNotFound
	}
	err := s.repo.UpsertCompatibility(ctx, productID, in)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:product:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return err
}

// DeleteCompatibility unlinks a vehicle specification from a spare part.
func (s *service) DeleteCompatibility(ctx context.Context, productID, vehicleID uuid.UUID) error {
	err := s.repo.DeleteCompatibility(ctx, productID, vehicleID)
	if err == nil && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "catalog:product:*")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return err
}

// GetProduct retrieves complete specification of a single auto part.
func (s *service) GetProduct(ctx context.Context, id uuid.UUID) (*Product, error) {
	return s.repo.GetProductByID(ctx, id)
}

// GetProductDetail fetches full product specification with vehicle compatibility table and Redis caching.
func (s *service) GetProductDetail(ctx context.Context, slug string) (*ProductDetail, error) {
	cleanSlug := strings.TrimSpace(slug)
	cacheKey := "catalog:product:slug:" + cleanSlug
	if s.cache != nil {
		var cached ProductDetail
		if ok, _ := s.cache.GetJSON(ctx, cacheKey, &cached); ok {
			return &cached, nil
		}
	}
	res, err := s.repo.GetProductBySlug(ctx, cleanSlug)
	if err == nil && s.cache != nil {
		_ = s.cache.SetJSON(ctx, cacheKey, res, 5*time.Minute)
	}
	return res, err
}

// GetRelatedProducts returns similar parts in same category for cross-selling with Redis caching.
func (s *service) GetRelatedProducts(ctx context.Context, categoryID uuid.UUID, excludeID uuid.UUID) ([]Product, error) {
	cacheKey := fmt.Sprintf("catalog:product:related:%s:%s", categoryID.String(), excludeID.String())
	if s.cache != nil {
		var cached []Product
		if ok, _ := s.cache.GetJSON(ctx, cacheKey, &cached); ok {
			return cached, nil
		}
	}
	res, err := s.repo.ListRelatedProducts(ctx, categoryID, excludeID, 4)
	if err == nil && s.cache != nil {
		_ = s.cache.SetJSON(ctx, cacheKey, res, 5*time.Minute)
	}
	return res, err
}

// GetUserVehicles returns garage vehicles owned by the customer.
func (s *service) GetUserVehicles(ctx context.Context, userID uuid.UUID) ([]UserVehicle, error) {
	return s.repo.ListUserVehicles(ctx, userID)
}

// AddUserVehicle validates and registers an automobile to customer garage.
func (s *service) AddUserVehicle(ctx context.Context, userID uuid.UUID, in CreateUserVehicleInput) (*UserVehicle, error) {
	makeStr := strings.TrimSpace(in.Make)
	modelStr := strings.TrimSpace(in.Model)
	engineStr := strings.TrimSpace(in.Engine)

	if makeStr == "" || modelStr == "" || in.Year <= 1970 || engineStr == "" {
		return nil, ErrInvalidVehicleData
	}

	uv := &UserVehicle{
		UserID:       userID,
		VehicleID:    in.VehicleID,
		Make:         makeStr,
		Model:        modelStr,
		Year:         in.Year,
		Engine:       engineStr,
		LicensePlate: in.LicensePlate,
		VIN:          in.VIN,
		Nickname:     in.Nickname,
		IsDefault:    in.IsDefault,
	}

	if err := s.repo.CreateUserVehicle(ctx, uv); err != nil {
		return nil, fmt.Errorf("service add user vehicle: %w", err)
	}
	return uv, nil
}

// RemoveUserVehicle deletes an owned vehicle from customer garage.
func (s *service) RemoveUserVehicle(ctx context.Context, id, userID uuid.UUID) error {
	return s.repo.DeleteUserVehicle(ctx, id, userID)
}

// MarkDefaultVehicle switches active vehicle used for parts compatibility filtering.
func (s *service) MarkDefaultVehicle(ctx context.Context, id, userID uuid.UUID) error {
	return s.repo.SetDefaultUserVehicle(ctx, id, userID)
}

// GetMaintenanceMilestones retrieves manufacturer-specific maintenance milestones.
func (s *service) GetMaintenanceMilestones(ctx context.Context, make, model string) ([]MaintenanceMilestone, error) {
	return s.repo.GetMilestones(ctx, make, model)
}

// CreateMaintenanceMilestone saves a customized periodic milestone created by an administrator.
func (s *service) CreateMaintenanceMilestone(ctx context.Context, in MaintenanceMilestone) (*MaintenanceMilestone, error) {
	if strings.TrimSpace(in.Title) == "" || in.IntervalKM <= 0 {
		return nil, errors.New("title and interval_km are required")
	}
	return s.repo.CreateMilestone(ctx, in)
}

// UpdateMaintenanceMilestone applies the same rules as creation to an edit.
func (s *service) UpdateMaintenanceMilestone(ctx context.Context, in MaintenanceMilestone) (*MaintenanceMilestone, error) {
	if strings.TrimSpace(in.Title) == "" || in.IntervalKM <= 0 {
		return nil, errors.New("title and interval_km are required")
	}
	return s.repo.UpdateMilestone(ctx, in)
}

// DeleteMaintenanceMilestone removes a milestone from the service book.
func (s *service) DeleteMaintenanceMilestone(ctx context.Context, id uuid.UUID) error {
	return s.repo.DeleteMilestone(ctx, id)
}

// GetServiceLogs returns recorded service events for a user's vehicle.
func (s *service) GetServiceLogs(ctx context.Context, userID uuid.UUID, vehicleID string) ([]VehicleServiceLog, error) {
	return s.repo.GetServiceLogs(ctx, userID, vehicleID)
}

// AddServiceLog records a maintenance or replacement event into customer's electronic service book.
func (s *service) AddServiceLog(ctx context.Context, userID uuid.UUID, in CreateServiceLogInput) (*VehicleServiceLog, error) {
	if in.Mileage < 0 || strings.TrimSpace(in.Title) == "" {
		return nil, errors.New("title and valid mileage are required")
	}
	if in.ServiceDate == "" {
		in.ServiceDate = time.Now().Format("2006-01-02")
	}
	return s.repo.CreateServiceLog(ctx, userID, in)
}

// RemoveServiceLog deletes a single maintenance entry belonging to user.
func (s *service) RemoveServiceLog(ctx context.Context, userID uuid.UUID, logID uuid.UUID) error {
	return s.repo.DeleteServiceLog(ctx, userID, logID)
}

// GetActiveBanners returns active banners sorted for frontend display.
func (s *service) GetActiveBanners(ctx context.Context) ([]MarketingBanner, error) {
	if s.cache != nil {
		var banners []MarketingBanner
		if ok, _ := s.cache.GetJSON(ctx, "catalog:banners:active", &banners); ok {
			return banners, nil
		}
	}
	res, err := s.repo.ListActiveBanners(ctx)
	if err == nil && s.cache != nil {
		_ = s.cache.SetJSON(ctx, "catalog:banners:active", res, 1*time.Hour)
	}
	return res, err
}

// GetAllBanners returns all banners for administrative portal.
func (s *service) GetAllBanners(ctx context.Context) ([]MarketingBanner, error) {
	return s.repo.ListAllBanners(ctx)
}

// CreateBanner validates and inserts a new promotional banner.
func (s *service) CreateBanner(ctx context.Context, in CreateBannerInput) (*MarketingBanner, error) {
	in.Title = strings.TrimSpace(in.Title)
	if in.Title == "" {
		return nil, errors.New("banner title is required")
	}
	if in.GradientStyle == "" {
		in.GradientStyle = "from-slate-900 via-slate-800 to-sky-950"
	}
	res, err := s.repo.CreateBanner(ctx, in)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:banners:active")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// UpdateBanner modifies promotional banner parameters.
func (s *service) UpdateBanner(ctx context.Context, id uuid.UUID, in UpdateBannerInput) (*MarketingBanner, error) {
	if in.Title != nil {
		t := strings.TrimSpace(*in.Title)
		if t == "" {
			return nil, errors.New("banner title cannot be empty")
		}
		in.Title = &t
	}
	res, err := s.repo.UpdateBanner(ctx, id, in)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:banners:active")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// DeleteBanner deletes a promotional banner by identifier.
func (s *service) DeleteBanner(ctx context.Context, id uuid.UUID) error {
	err := s.repo.DeleteBanner(ctx, id)
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:banners:active")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return err
}

// GetSiteSettings retrieves dynamic CMS settings for website navigation and footers.
func (s *service) GetSiteSettings(ctx context.Context) (*SiteSettings, error) {
	if s.cache != nil {
		var settings SiteSettings
		if ok, _ := s.cache.GetJSON(ctx, "catalog:settings:site", &settings); ok {
			settings.FeatureFlags = withFlagDefaults(settings.FeatureFlags)
			return &settings, nil
		}
	}
	res, err := s.repo.GetSiteSettings(ctx)
	if err == nil {
		res.FeatureFlags = withFlagDefaults(res.FeatureFlags)
	}
	if err == nil && s.cache != nil {
		_ = s.cache.SetJSON(ctx, "catalog:settings:site", res, 1*time.Hour)
	}
	return res, err
}

// UpdateSiteSettings persists updated CMS configurations.
func (s *service) UpdateSiteSettings(ctx context.Context, in UpdateSiteSettingsInput) (*SiteSettings, error) {
	res, err := s.repo.UpdateSiteSettings(ctx, in)
	if err == nil {
		res.FeatureFlags = withFlagDefaults(res.FeatureFlags)
	}
	if err == nil && s.cache != nil {
		_ = s.cache.Del(ctx, "catalog:settings:site", "catalog:home:overview")
		_ = s.cache.FlushPattern(ctx, "etag:*")
	}
	return res, err
}

// GetHomeOverview aggregates banners, settings, categories, featured products, and brands concurrently.
func (s *service) GetHomeOverview(ctx context.Context) (*HomeOverview, error) {
	const cacheKey = "catalog:home:overview"
	if s.cache != nil {
		var cached HomeOverview
		if ok, _ := s.cache.GetJSON(ctx, cacheKey, &cached); ok {
			return &cached, nil
		}
	}

	var (
		banners    []MarketingBanner
		settings   *SiteSettings
		categories []Category
		products   []Product
		brands     []Brand
		vehicles   []Vehicle
		wg         sync.WaitGroup
	)

	wg.Add(6)
	go func() {
		defer wg.Done()
		res, err := s.repo.ListActiveBanners(ctx)
		if err != nil {
			banners = []MarketingBanner{}
			return
		}
		banners = res
	}()
	go func() {
		defer wg.Done()
		res, err := s.repo.GetSiteSettings(ctx)
		if err != nil {
			settings = defaultFallbackSettings()
			return
		}
		settings = res
	}()
	go func() {
		defer wg.Done()
		res, err := s.repo.ListCategories(ctx)
		if err != nil {
			categories = []Category{}
			return
		}
		categories = res
	}()
	go func() {
		defer wg.Done()
		res, err := s.repo.ListProducts(ctx, ProductFilter{Limit: 12})
		if err != nil {
			products = []Product{}
			return
		}
		products = res
	}()
	go func() {
		defer wg.Done()
		res, err := s.repo.ListBrands(ctx)
		if err != nil {
			brands = []Brand{}
			return
		}
		brands = res
	}()
	go func() {
		defer wg.Done()
		res, err := s.repo.ListVehicles(ctx, "")
		if err != nil {
			vehicles = []Vehicle{}
			return
		}
		vehicles = res
	}()
	wg.Wait()

	overview := &HomeOverview{
		Banners:          banners,
		Settings:         settings,
		Categories:       categories,
		FeaturedProducts: products,
		Brands:           brands,
		Vehicles:         vehicles,
	}
	if s.cache != nil {
		_ = s.cache.SetJSON(ctx, cacheKey, overview, 60*time.Second)
	}
	return overview, nil
}

// BulkImportProducts upserts imported product rows and invalidates storefront caches.
func (s *service) BulkImportProducts(ctx context.Context, rows []ImportProductRow, dryRun bool) (*ImportProductsResult, error) {
	if len(rows) == 0 {
		return nil, errors.New("import rows cannot be empty")
	}
	if len(rows) > 500 {
		return nil, errors.New("maximum 500 rows per import")
	}
	if gateErr := s.maySubmit(ctx); gateErr != nil && !dryRun {
		preview, err := s.repo.BulkImportProducts(ctx, rows, true)
		if err != nil {
			return nil, err
		}
		if preview.Created > 0 {
			return nil, gateErr
		}
	}
	res, err := s.repo.BulkImportProducts(ctx, rows, dryRun)
	if err == nil && !dryRun && s.cache != nil {
		_ = s.cache.FlushPattern(ctx, "etag:*")
		_ = s.cache.FlushPattern(ctx, "catalog:*")
	}
	return res, err
}
