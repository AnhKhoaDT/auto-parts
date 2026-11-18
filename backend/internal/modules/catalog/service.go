package catalog

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
)

var (
	ErrInvalidVehicleData = errors.New("make, model, year, and engine are required")
)

// Service defines domain use cases for catalog browsing and garage management.
type Service interface {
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
	GetServiceLogs(ctx context.Context, userID uuid.UUID, vehicleID string) ([]VehicleServiceLog, error)
	AddServiceLog(ctx context.Context, userID uuid.UUID, in CreateServiceLogInput) (*VehicleServiceLog, error)
	RemoveServiceLog(ctx context.Context, userID uuid.UUID, logID uuid.UUID) error

	// Marketing banner operations
	GetActiveBanners(ctx context.Context) ([]MarketingBanner, error)
	GetAllBanners(ctx context.Context) ([]MarketingBanner, error)
	CreateBanner(ctx context.Context, in CreateBannerInput) (*MarketingBanner, error)
	UpdateBanner(ctx context.Context, id uuid.UUID, in UpdateBannerInput) (*MarketingBanner, error)
	DeleteBanner(ctx context.Context, id uuid.UUID) error

	// Website CMS settings
	GetSiteSettings(ctx context.Context) (*SiteSettings, error)
	UpdateSiteSettings(ctx context.Context, in UpdateSiteSettingsInput) (*SiteSettings, error)

	// Homepage unified overview
	GetHomeOverview(ctx context.Context) (*HomeOverview, error)
}

type service struct {
	repo Repository
}

// NewService instantiates a catalog domain service with repository dependency.
func NewService(repo Repository) Service {
	return &service{repo: repo}
}

// GetCategories returns active automotive product categories.
func (s *service) GetCategories(ctx context.Context) ([]Category, error) {
	return s.repo.ListCategories(ctx)
}

// GetAdminCategories returns all component categories for management.
func (s *service) GetAdminCategories(ctx context.Context) ([]Category, error) {
	return s.repo.ListAllCategories(ctx)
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
	return s.repo.CreateCategory(ctx, in)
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
	return s.repo.UpdateCategory(ctx, id, in)
}

// DeleteCategory removes a category if no products reference it.
func (s *service) DeleteCategory(ctx context.Context, id uuid.UUID) error {
	return s.repo.DeleteCategory(ctx, id)
}

// GetBrands returns all registered brands.
func (s *service) GetBrands(ctx context.Context) ([]Brand, error) {
	return s.repo.ListBrands(ctx)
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
	return s.repo.CreateBrand(ctx, in)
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
	return s.repo.UpdateBrand(ctx, id, in)
}

// DeleteBrand removes an automotive brand by identifier.
func (s *service) DeleteBrand(ctx context.Context, id uuid.UUID) error {
	return s.repo.DeleteBrand(ctx, id)
}

// GetVehicles retrieves vehicle specifications filtered by manufacturer.
func (s *service) GetVehicles(ctx context.Context, make string) ([]Vehicle, error) {
	return s.repo.ListVehicles(ctx, strings.TrimSpace(make))
}

// CreateVehicle validates and registers an automotive model specification.
func (s *service) CreateVehicle(ctx context.Context, in CreateVehicleInput) (*Vehicle, error) {
	in.Make = strings.TrimSpace(in.Make)
	in.Model = strings.TrimSpace(in.Model)
	in.Engine = strings.TrimSpace(in.Engine)
	if in.Make == "" || in.Model == "" || in.Engine == "" {
		return nil, errors.New("make, model, and engine are required")
	}
	if in.YearFrom <= 1970 {
		in.YearFrom = 2000
	}
	if in.YearTo < in.YearFrom {
		in.YearTo = in.YearFrom
	}
	return s.repo.CreateVehicle(ctx, in)
}

// UpdateVehicle modifies an existing vehicle specification.
func (s *service) UpdateVehicle(ctx context.Context, id uuid.UUID, in UpdateVehicleInput) (*Vehicle, error) {
	return s.repo.UpdateVehicle(ctx, id, in)
}

// DeleteVehicle removes a vehicle specification by ID.
func (s *service) DeleteVehicle(ctx context.Context, id uuid.UUID) error {
	return s.repo.DeleteVehicle(ctx, id)
}

// GetProducts searches and returns spare parts based on automotive criteria.
func (s *service) GetProducts(ctx context.Context, filter ProductFilter) ([]Product, error) {
	return s.repo.ListProducts(ctx, filter)
}

// GetProduct retrieves complete specification of a single auto part.
func (s *service) GetProduct(ctx context.Context, id uuid.UUID) (*Product, error) {
	return s.repo.GetProductByID(ctx, id)
}

// GetProductDetail fetches full product specification with vehicle compatibility table.
func (s *service) GetProductDetail(ctx context.Context, slug string) (*ProductDetail, error) {
	return s.repo.GetProductBySlug(ctx, strings.TrimSpace(slug))
}

// GetRelatedProducts returns similar parts in same category for cross-selling.
func (s *service) GetRelatedProducts(ctx context.Context, categoryID uuid.UUID, excludeID uuid.UUID) ([]Product, error) {
	return s.repo.ListRelatedProducts(ctx, categoryID, excludeID, 4)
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
	return s.repo.ListActiveBanners(ctx)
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
	return s.repo.CreateBanner(ctx, in)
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
	return s.repo.UpdateBanner(ctx, id, in)
}

// DeleteBanner deletes a promotional banner by identifier.
func (s *service) DeleteBanner(ctx context.Context, id uuid.UUID) error {
	return s.repo.DeleteBanner(ctx, id)
}

// GetSiteSettings retrieves dynamic CMS settings for website navigation and footers.
func (s *service) GetSiteSettings(ctx context.Context) (*SiteSettings, error) {
	return s.repo.GetSiteSettings(ctx)
}

// UpdateSiteSettings persists updated CMS configurations.
func (s *service) UpdateSiteSettings(ctx context.Context, in UpdateSiteSettingsInput) (*SiteSettings, error) {
	return s.repo.UpdateSiteSettings(ctx, in)
}

// GetHomeOverview aggregates banners, settings, categories, featured products, and brands.
func (s *service) GetHomeOverview(ctx context.Context) (*HomeOverview, error) {
	banners, err := s.repo.ListActiveBanners(ctx)
	if err != nil {
		banners = []MarketingBanner{}
	}
	settings, err := s.repo.GetSiteSettings(ctx)
	if err != nil {
		settings = defaultFallbackSettings()
	}
	categories, err := s.repo.ListCategories(ctx)
	if err != nil {
		categories = []Category{}
	}
	products, err := s.repo.ListProducts(ctx, ProductFilter{Limit: 12})
	if err != nil {
		products = []Product{}
	}
	brands, err := s.repo.ListBrands(ctx)
	if err != nil {
		brands = []Brand{}
	}
	vehicles, err := s.repo.ListVehicles(ctx, "")
	if err != nil {
		vehicles = []Vehicle{}
	}

	return &HomeOverview{
		Banners:          banners,
		Settings:         settings,
		Categories:       categories,
		FeaturedProducts: products,
		Brands:           brands,
		Vehicles:         vehicles,
	}, nil
}




