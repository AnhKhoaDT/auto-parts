package catalog

import (
	"time"

	"github.com/google/uuid"
)

// Category groups parts by automotive system.
type Category struct {
	// SellerID marks a shop-private entry; nil entries are shared and managed by Admin.
	SellerID    *uuid.UUID `json:"seller_id,omitempty"`
	ID          uuid.UUID  `json:"id"`
	Name        string     `json:"name"`
	Slug        string     `json:"slug"`
	Code        string     `json:"code"`
	Description *string    `json:"description,omitempty"`
	IconName    string     `json:"icon_name"`
	SortOrder   int        `json:"sort_order"`
	IsActive    bool       `json:"is_active"`
	CreatedAt   time.Time  `json:"created_at"`
}

// CreateCategoryInput holds payload for creating a new component category.
type CreateCategoryInput struct {
	Name        string  `json:"name"`
	Slug        string  `json:"slug"`
	Code        string  `json:"code"`
	Description *string `json:"description,omitempty"`
	IconName    string  `json:"icon_name"`
	SortOrder   int     `json:"sort_order"`
	IsActive    bool    `json:"is_active"`
}

// UpdateCategoryInput holds payload for updating an existing category.
type UpdateCategoryInput struct {
	Name        *string `json:"name,omitempty"`
	Slug        *string `json:"slug,omitempty"`
	Code        *string `json:"code,omitempty"`
	Description *string `json:"description,omitempty"`
	IconName    *string `json:"icon_name,omitempty"`
	SortOrder   *int    `json:"sort_order,omitempty"`
	IsActive    *bool   `json:"is_active,omitempty"`
}

// Brand represents an automotive parts manufacturer or OEM.
type Brand struct {
	ID        uuid.UUID `json:"id"`
	Name      string    `json:"name"`
	Slug      string    `json:"slug"`
	Country   *string   `json:"country,omitempty"`
	LogoURL   *string   `json:"logo_url,omitempty"`
	IsOEM     bool      `json:"is_oem"`
	CreatedAt time.Time `json:"created_at"`
}

// CreateBrandInput holds payload for creating a brand or OEM manufacturer.
type CreateBrandInput struct {
	Name    string  `json:"name"`
	Slug    string  `json:"slug"`
	Country *string `json:"country,omitempty"`
	LogoURL *string `json:"logo_url,omitempty"`
	IsOEM   bool    `json:"is_oem"`
}

// UpdateBrandInput holds payload for updating a brand or OEM manufacturer.
type UpdateBrandInput struct {
	Name    *string `json:"name,omitempty"`
	Slug    *string `json:"slug,omitempty"`
	Country *string `json:"country,omitempty"`
	LogoURL *string `json:"logo_url,omitempty"`
	IsOEM   *bool   `json:"is_oem,omitempty"`
}

// Vehicle defines a specific automobile model and engine specification.
type Vehicle struct {
	// SellerID marks a shop-private entry; nil entries are shared and managed by Admin.
	SellerID  *uuid.UUID `json:"seller_id,omitempty"`
	ID        uuid.UUID  `json:"id"`
	Make      string     `json:"make"`
	Model     string     `json:"model"`
	YearFrom  int        `json:"year_from"`
	YearTo    int        `json:"year_to"`
	Engine    string     `json:"engine"`
	FuelType  string     `json:"fuel_type"`
	CreatedAt time.Time  `json:"created_at"`
}

// CreateVehicleInput holds payload for registering an automotive model specification.
type CreateVehicleInput struct {
	Make     string `json:"make"`
	Model    string `json:"model"`
	YearFrom int    `json:"year_from"`
	YearTo   int    `json:"year_to"`
	Engine   string `json:"engine"`
	FuelType string `json:"fuel_type"`
}

// UpdateVehicleInput holds payload for modifying an automotive model specification.
type UpdateVehicleInput struct {
	Make     *string `json:"make,omitempty"`
	Model    *string `json:"model,omitempty"`
	YearFrom *int    `json:"year_from,omitempty"`
	YearTo   *int    `json:"year_to,omitempty"`
	Engine   *string `json:"engine,omitempty"`
	FuelType *string `json:"fuel_type,omitempty"`
}

// Product represents a sellable auto spare part with OEM and retail pricing.
type Product struct {
	ModerationStatus  string    `json:"moderation_status,omitempty"`
	ModerationReason  string    `json:"moderation_reason,omitempty"`
	ID                uuid.UUID `json:"id"`
	OEMNumber         string    `json:"oem_number"`
	SKU               string    `json:"sku"`
	Name              string    `json:"name"`
	Slug              string    `json:"slug"`
	BrandID           uuid.UUID `json:"brand_id"`
	BrandName         string    `json:"brand_name,omitempty"`
	CategoryID        uuid.UUID `json:"category_id"`
	CategoryName      string    `json:"category_name,omitempty"`
	SellerID          uuid.UUID `json:"seller_id,omitempty"`
	SellerName        string    `json:"seller_name,omitempty"`
	SellerSlug        string    `json:"seller_slug,omitempty"`
	Grade             string    `json:"grade"`
	RetailPrice       int64     `json:"retail_price"`
	WholesalePrice    int64     `json:"wholesale_price"`
	OriginalPrice     int64     `json:"original_price"`
	StockQuantity     int       `json:"stock_quantity"`
	ReservedQuantity  int       `json:"reserved_quantity"`
	MinStockThreshold int       `json:"min_stock_threshold"`
	WarehouseLocation string    `json:"warehouse_location"`
	WarrantyMonths    int       `json:"warranty_months"`
	ImageURL          *string   `json:"image_url,omitempty"`
	VideoURL          *string   `json:"video_url,omitempty"`
	Description       *string   `json:"description,omitempty"`
	IsActive          bool      `json:"is_active"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
	SoldCount         int       `json:"sold_count"`
	RatingCount       int       `json:"rating_count"`
	RatingAvg         float64   `json:"rating_avg"`
}

// AdminProductFilter defines pagination and filters for inventory management.
type AdminProductFilter struct {
	SellerID    *uuid.UUID
	CategoryID  *uuid.UUID
	BrandID     *uuid.UUID
	StockStatus string
	Search      string
	Page        int
	Limit       int
}

// PaginatedProducts wraps paginated inventory results.
type PaginatedProducts struct {
	Products   []Product `json:"products"`
	Total      int       `json:"total"`
	Page       int       `json:"page"`
	Limit      int       `json:"limit"`
	TotalPages int       `json:"totalPages"`
}

// CreateProductInput defines fields for creating a new spare part SKU.
type CreateProductInput struct {
	OEMNumber         string    `json:"oem_number"`
	SKU               string    `json:"sku"`
	Name              string    `json:"name"`
	Slug              string    `json:"slug"`
	BrandID           uuid.UUID `json:"brand_id"`
	CategoryID        uuid.UUID `json:"category_id"`
	Grade             string    `json:"grade"`
	RetailPrice       int64     `json:"retail_price"`
	WholesalePrice    int64     `json:"wholesale_price"`
	OriginalPrice     int64     `json:"original_price"`
	StockQuantity     int       `json:"stock_quantity"`
	MinStockThreshold *int      `json:"min_stock_threshold"`
	WarehouseLocation string    `json:"warehouse_location"`
	WarrantyMonths    *int      `json:"warranty_months"`
	ImageURL          *string   `json:"image_url,omitempty"`
	VideoURL          *string   `json:"video_url,omitempty"`
	Description       *string   `json:"description,omitempty"`
}

// ImportProductRow defines a single row sent by the admin bulk CSV/Excel importer.
type ImportProductRow struct {
	Row               int    `json:"row"`
	SKU               string `json:"sku"`
	OEMNumber         string `json:"oem_number"`
	Name              string `json:"name"`
	Brand             string `json:"brand"`
	Category          string `json:"category"`
	Grade             string `json:"grade"`
	RetailPrice       int64  `json:"retail_price"`
	WholesalePrice    int64  `json:"wholesale_price"`
	StockQuantity     *int   `json:"stock_quantity"`
	WarehouseLocation string `json:"warehouse_location"`
	WarrantyMonths    *int   `json:"warranty_months"`
}

// ImportProductError reports a row-level validation or lookup error during bulk import.
type ImportProductError struct {
	Row     int    `json:"row"`
	SKU     string `json:"sku"`
	Code    string `json:"code"`
	Message string `json:"message"`
}

// ImportProductsResult summarizes a bulk product import execution.
type ImportProductsResult struct {
	UpdatedRows []int                `json:"updated_rows"`
	Created     int                  `json:"created"`
	Updated     int                  `json:"updated"`
	Errors      []ImportProductError `json:"errors"`
}

// UpdateProductInput defines fields for editing an existing spare part SKU.
type UpdateProductInput struct {
	OEMNumber         *string    `json:"oem_number,omitempty"`
	SKU               *string    `json:"sku,omitempty"`
	Name              *string    `json:"name,omitempty"`
	BrandID           *uuid.UUID `json:"brand_id,omitempty"`
	CategoryID        *uuid.UUID `json:"category_id,omitempty"`
	Grade             *string    `json:"grade,omitempty"`
	RetailPrice       *int64     `json:"retail_price,omitempty"`
	WholesalePrice    *int64     `json:"wholesale_price,omitempty"`
	OriginalPrice     *int64     `json:"original_price,omitempty"`
	StockQuantity     *int       `json:"stock_quantity,omitempty"`
	MinStockThreshold *int       `json:"min_stock_threshold,omitempty"`
	WarehouseLocation *string    `json:"warehouse_location,omitempty"`
	WarrantyMonths    *int       `json:"warranty_months,omitempty"`
	ImageURL          *string    `json:"image_url,omitempty"`
	VideoURL          *string    `json:"video_url,omitempty"`
	Description       *string    `json:"description,omitempty"`
	IsActive          *bool      `json:"is_active,omitempty"`
}

// FitmentPartItem holds a spare part and its compatible vehicles for Admin Fitment Matrix.
type FitmentPartItem struct {
	Product
	Compatibilities []VehicleCompatibility `json:"compatibilities"`
}

// PaginatedFitment wraps paginated fitment matrix results.
type PaginatedFitment struct {
	Items      []FitmentPartItem `json:"items"`
	Total      int               `json:"total"`
	Page       int               `json:"page"`
	Limit      int               `json:"limit"`
	TotalPages int               `json:"totalPages"`
}

// UpsertCompatibilityInput links a product to a vehicle model.
type UpsertCompatibilityInput struct {
	VehicleID uuid.UUID `json:"vehicle_id"`
	Position  *string   `json:"position,omitempty"`
	Notes     *string   `json:"notes,omitempty"`
}

// AdjustStockInput defines delta or absolute shelf adjustment.
type AdjustStockInput struct {
	Delta             *int    `json:"delta,omitempty"`
	StockQuantity     *int    `json:"stock_quantity,omitempty"`
	WarehouseLocation *string `json:"warehouse_location,omitempty"`
	MinStockThreshold *int    `json:"min_stock_threshold,omitempty"`
}

// ProductFilter defines query parameters for searching and filtering spare parts.
type ProductFilter struct {
	VehicleID    *uuid.UUID `json:"vehicle_id"`
	Make         *string    `json:"make"`
	Model        *string    `json:"model"`
	Year         int        `json:"year"`
	CategorySlug *string    `json:"category_slug"`
	BrandSlug    *string    `json:"brand_slug"`
	Search       *string    `json:"search"`
	Limit        int        `json:"limit"`
	Offset       int        `json:"offset"`
}

// UserVehicle models a customer's vehicle saved to their garage profile.
type UserVehicle struct {
	ID           uuid.UUID  `json:"id"`
	UserID       uuid.UUID  `json:"user_id"`
	VehicleID    *uuid.UUID `json:"vehicle_id,omitempty"`
	Make         string     `json:"make"`
	Model        string     `json:"model"`
	Year         int        `json:"year"`
	Engine       string     `json:"engine"`
	LicensePlate *string    `json:"license_plate,omitempty"`
	VIN          *string    `json:"vin,omitempty"`
	Nickname     *string    `json:"nickname,omitempty"`
	IsDefault    bool       `json:"is_default"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

// CreateUserVehicleInput holds payload to add a vehicle to the garage.
type CreateUserVehicleInput struct {
	VehicleID    *uuid.UUID `json:"vehicle_id"`
	Make         string     `json:"make"`
	Model        string     `json:"model"`
	Year         int        `json:"year"`
	Engine       string     `json:"engine"`
	LicensePlate *string    `json:"license_plate"`
	VIN          *string    `json:"vin"`
	Nickname     *string    `json:"nickname"`
	IsDefault    bool       `json:"is_default"`
}

// VehicleCompatibility models compatibility between product and automobile.
type VehicleCompatibility struct {
	VehicleID uuid.UUID `json:"vehicle_id"`
	Make      string    `json:"make"`
	Model     string    `json:"model"`
	YearFrom  int       `json:"year_from"`
	YearTo    int       `json:"year_to"`
	Engine    string    `json:"engine"`
	FuelType  string    `json:"fuel_type"`
	Position  *string   `json:"position,omitempty"`
	Notes     *string   `json:"notes,omitempty"`
}

// ProductTier represents an admin-managed quality/price tier for a spare part.
type ProductTier struct {
	ID               uuid.UUID `json:"id"`
	ProductID        uuid.UUID `json:"product_id"`
	TierKey          string    `json:"tier_key"`
	Name             string    `json:"name"`
	Badge            string    `json:"badge"`
	BrandName        string    `json:"brand_name"`
	Country          string    `json:"country"`
	RetailPrice      int64     `json:"retail_price"`
	WholesalePrice   int64     `json:"wholesale_price"`
	OriginalPrice    int64     `json:"original_price"`
	StockQuantity    int       `json:"stock_quantity"`
	ReservedQuantity int       `json:"reserved_quantity"`
	WarrantyMonths   int       `json:"warranty_months"`
	Durability       string    `json:"durability"`
	Description      string    `json:"description"`
	IsRecommended    bool      `json:"is_recommended"`
	SortOrder        int       `json:"sort_order"`
}

// UpsertProductTierInput defines payload for creating or updating a product tier.
type UpsertProductTierInput struct {
	TierKey        string `json:"tier_key"`
	Name           string `json:"name"`
	Badge          string `json:"badge"`
	BrandName      string `json:"brand_name"`
	Country        string `json:"country"`
	RetailPrice    int64  `json:"retail_price"`
	WholesalePrice int64  `json:"wholesale_price"`
	OriginalPrice  int64  `json:"original_price"`
	StockQuantity  int    `json:"stock_quantity"`
	WarrantyMonths int    `json:"warranty_months"`
	Durability     string `json:"durability"`
	Description    string `json:"description"`
	IsRecommended  bool   `json:"is_recommended"`
	SortOrder      int    `json:"sort_order"`
}

// ProductDetail holds comprehensive part specifications and vehicle fitment.
type ProductDetail struct {
	Product
	BrandCountry    *string                `json:"brand_country,omitempty"`
	Compatibilities []VehicleCompatibility `json:"compatibilities"`
	Tiers           []ProductTier          `json:"tiers"`
}

// MaintenanceMilestone models a scheduled service milestone for an automotive make and model.
type MaintenanceMilestone struct {
	ID               uuid.UUID `json:"id"`
	Make             string    `json:"make"`
	Model            string    `json:"model"`
	IntervalKM       int       `json:"interval_km"`
	Title            string    `json:"title"`
	Description      string    `json:"description"`
	Items            []string  `json:"items"`
	RecommendedParts []string  `json:"recommended_parts"`
	IsMajor          bool      `json:"is_major"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// VehicleServiceLog models a user's maintenance log entry for their car.
type VehicleServiceLog struct {
	ID            uuid.UUID `json:"id"`
	UserID        uuid.UUID `json:"user_id"`
	UserVehicleID string    `json:"user_vehicle_id"`
	ServiceDate   string    `json:"service_date"`
	Mileage       int       `json:"mileage"`
	Title         string    `json:"title"`
	ServiceItems  []string  `json:"service_items"`
	GarageName    string    `json:"garage_name"`
	Cost          int64     `json:"cost"`
	Notes         string    `json:"notes"`
	CreatedAt     time.Time `json:"created_at"`
}

// CreateServiceLogInput holds input payload for logging a vehicle service event.
type CreateServiceLogInput struct {
	UserVehicleID string   `json:"user_vehicle_id"`
	ServiceDate   string   `json:"service_date"`
	Mileage       int      `json:"mileage"`
	Title         string   `json:"title"`
	ServiceItems  []string `json:"service_items"`
	GarageName    string   `json:"garage_name"`
	Cost          int64    `json:"cost"`
	Notes         string   `json:"notes"`
}

// MarketingBanner represents a promotional hero banner managed by administrators.
type MarketingBanner struct {
	ID            uuid.UUID `json:"id"`
	Badge         string    `json:"badge"`
	Title         string    `json:"title"`
	Subtitle      string    `json:"subtitle"`
	LinkURL       string    `json:"link_url"`
	ImageURL      string    `json:"image_url"`
	GradientStyle string    `json:"gradient_style"`
	IsActive      bool      `json:"is_active"`
	DisplayOrder  int       `json:"display_order"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// CreateBannerInput holds input payload for creating a new promotional banner.
type CreateBannerInput struct {
	Badge         string `json:"badge"`
	Title         string `json:"title"`
	Subtitle      string `json:"subtitle"`
	LinkURL       string `json:"link_url"`
	ImageURL      string `json:"image_url"`
	GradientStyle string `json:"gradient_style"`
	IsActive      bool   `json:"is_active"`
	DisplayOrder  int    `json:"display_order"`
}

// UpdateBannerInput holds input payload for updating an existing promotional banner.
type UpdateBannerInput struct {
	Badge         *string `json:"badge,omitempty"`
	Title         *string `json:"title,omitempty"`
	Subtitle      *string `json:"subtitle,omitempty"`
	LinkURL       *string `json:"link_url,omitempty"`
	ImageURL      *string `json:"image_url,omitempty"`
	GradientStyle *string `json:"gradient_style,omitempty"`
	IsActive      *bool   `json:"is_active,omitempty"`
	DisplayOrder  *int    `json:"display_order,omitempty"`
}

// ValuePropItem represents an individual service commitment card.
type ValuePropItem struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Icon        string `json:"icon"`
}

// FooterLinkItem represents a navigation hyperlink in the footer.
type FooterLinkItem struct {
	Title string `json:"title"`
	URL   string `json:"url"`
}

// SiteSettings represents dynamic CMS configuration for website headers, footers, and commitments.
type SiteSettings struct {
	ID                   string            `json:"id"`
	Hotline              string            `json:"hotline"`
	Zalo                 string            `json:"zalo"`
	WorkingHours         string            `json:"working_hours"`
	Announcement         string            `json:"announcement"`
	CompanyName          string            `json:"company_name"`
	SupportEmail         string            `json:"support_email"`
	HeadquartersAddress  string            `json:"headquarters_address"`
	WarehouseAddress     string            `json:"warehouse_address"`
	CopyrightText        string            `json:"copyright_text"`
	PaymentDesc          string            `json:"payment_desc"`
	PaymentMethods       []string          `json:"payment_methods"`
	CustomerSupportLinks []FooterLinkItem  `json:"customer_support_links"`
	AboutLinks           []FooterLinkItem  `json:"about_links"`
	ValueProps           []ValuePropItem   `json:"value_props"`
	ExpressShippingFee   int64             `json:"express_shipping_fee"`
	StandardShippingFee  int64             `json:"standard_shipping_fee"`
	FreeShipThreshold    int64             `json:"free_ship_threshold"`
	BankCode             string            `json:"bank_code"`
	BankName             string            `json:"bank_name"`
	BankAccountNumber    string            `json:"bank_account_number"`
	BankAccountName      string            `json:"bank_account_name"`
	WarrantyPolicies     []string          `json:"warranty_policies"`
	FeatureFlags         map[string]bool   `json:"feature_flags"`
	SMSAvailable         bool              `json:"sms_available"`
	B2BAvailable         bool              `json:"b2b_available"`
	LegalLinks           []FooterLinkItem  `json:"legal_links"`
	LegalInfo            map[string]string `json:"legal_info"`
	UpdatedAt            time.Time         `json:"updated_at"`
}

// UpdateSiteSettingsInput holds payload for updating website CMS configuration.
type UpdateSiteSettingsInput struct {
	Hotline              *string            `json:"hotline,omitempty"`
	Zalo                 *string            `json:"zalo,omitempty"`
	WorkingHours         *string            `json:"working_hours,omitempty"`
	Announcement         *string            `json:"announcement,omitempty"`
	CompanyName          *string            `json:"company_name,omitempty"`
	SupportEmail         *string            `json:"support_email,omitempty"`
	HeadquartersAddress  *string            `json:"headquarters_address,omitempty"`
	WarehouseAddress     *string            `json:"warehouse_address,omitempty"`
	CopyrightText        *string            `json:"copyright_text,omitempty"`
	PaymentDesc          *string            `json:"payment_desc,omitempty"`
	PaymentMethods       *[]string          `json:"payment_methods,omitempty"`
	CustomerSupportLinks *[]FooterLinkItem  `json:"customer_support_links,omitempty"`
	AboutLinks           *[]FooterLinkItem  `json:"about_links,omitempty"`
	ValueProps           *[]ValuePropItem   `json:"value_props,omitempty"`
	ExpressShippingFee   *int64             `json:"express_shipping_fee,omitempty"`
	StandardShippingFee  *int64             `json:"standard_shipping_fee,omitempty"`
	FreeShipThreshold    *int64             `json:"free_ship_threshold,omitempty"`
	BankCode             *string            `json:"bank_code,omitempty"`
	BankName             *string            `json:"bank_name,omitempty"`
	BankAccountNumber    *string            `json:"bank_account_number,omitempty"`
	BankAccountName      *string            `json:"bank_account_name,omitempty"`
	WarrantyPolicies     *[]string          `json:"warranty_policies,omitempty"`
	FeatureFlags         *map[string]bool   `json:"feature_flags,omitempty"`
	LegalLinks           *[]FooterLinkItem  `json:"legal_links,omitempty"`
	LegalInfo            *map[string]string `json:"legal_info,omitempty"`
}

// HomeOverview aggregates core storefront metadata into a single cached payload.
type HomeOverview struct {
	Banners          []MarketingBanner `json:"banners"`
	Settings         *SiteSettings     `json:"settings"`
	Categories       []Category        `json:"categories"`
	FeaturedProducts []Product         `json:"featuredProducts"`
	Brands           []Brand           `json:"brands"`
	Vehicles         []Vehicle         `json:"vehicles"`
}
