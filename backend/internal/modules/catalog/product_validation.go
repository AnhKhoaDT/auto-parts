package catalog

import (
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgconn"
)

var (
	// ErrInvalidProduct marks product input that failed validation.
	ErrInvalidProduct = errors.New("invalid product")
	// ErrDuplicateProduct marks a SKU or slug that already exists.
	ErrDuplicateProduct = errors.New("product sku already exists")
	// ErrInvalidReference marks a brand or category that does not exist.
	ErrInvalidReference = errors.New("brand or category does not exist")
)

const maxMoney = 10_000_000_000

func invalidProduct(format string, args ...any) error {
	return fmt.Errorf("%w: %s", ErrInvalidProduct, fmt.Sprintf(format, args...))
}

func checkText(field, v string, min, max int) error {
	if n := utf8.RuneCountInString(v); n < min || n > max {
		return invalidProduct("%s must be %d-%d characters", field, min, max)
	}
	return nil
}

func checkMoney(field string, v int64) error {
	if v < 0 || v > maxMoney {
		return invalidProduct("%s must be between 0 and %d", field, int64(maxMoney))
	}
	return nil
}

func validateCreateProduct(in *CreateProductInput) error {
	in.Name, in.OEMNumber, in.SKU = strings.TrimSpace(in.Name), strings.TrimSpace(in.OEMNumber), strings.TrimSpace(in.SKU)
	in.Grade, in.WarehouseLocation = strings.TrimSpace(in.Grade), strings.TrimSpace(in.WarehouseLocation)
	checks := []error{
		checkText("name", in.Name, 2, 200), checkText("oem_number", in.OEMNumber, 2, 100), checkText("sku", in.SKU, 2, 100),
		checkMoney("retail_price", in.RetailPrice), checkMoney("wholesale_price", in.WholesalePrice), checkMoney("original_price", in.OriginalPrice),
	}
	for _, err := range checks {
		if err != nil {
			return err
		}
	}
	if in.WholesalePrice > in.RetailPrice {
		return invalidProduct("wholesale_price must not exceed retail_price")
	}
	if in.StockQuantity < 0 || in.MinStockThreshold < 0 || in.WarrantyMonths < 0 || in.WarrantyMonths > 120 {
		return invalidProduct("stock, threshold and warranty months must be non-negative (warranty up to 120)")
	}
	if utf8.RuneCountInString(in.Grade) > 50 || utf8.RuneCountInString(in.WarehouseLocation) > 100 {
		return invalidProduct("grade or warehouse_location is too long")
	}
	return nil
}

func validateUpdateProduct(in *UpdateProductInput) error {
	if in.Name != nil {
		if err := checkText("name", strings.TrimSpace(*in.Name), 2, 200); err != nil {
			return err
		}
	}
	if in.SKU != nil {
		if err := checkText("sku", strings.TrimSpace(*in.SKU), 2, 100); err != nil {
			return err
		}
	}
	if in.OEMNumber != nil {
		if err := checkText("oem_number", strings.TrimSpace(*in.OEMNumber), 2, 100); err != nil {
			return err
		}
	}
	for field, v := range map[string]*int64{"retail_price": in.RetailPrice, "wholesale_price": in.WholesalePrice, "original_price": in.OriginalPrice} {
		if v == nil {
			continue
		}
		if err := checkMoney(field, *v); err != nil {
			return err
		}
	}
	if in.RetailPrice != nil && in.WholesalePrice != nil && *in.WholesalePrice > *in.RetailPrice {
		return invalidProduct("wholesale_price must not exceed retail_price")
	}
	for _, v := range []*int{in.StockQuantity, in.MinStockThreshold, in.WarrantyMonths} {
		if v != nil && (*v < 0 || *v > 10_000_000) {
			return invalidProduct("stock, threshold and warranty months must be non-negative")
		}
	}
	return nil
}

func validateAdjustStock(in AdjustStockInput) error {
	if in.StockQuantity != nil && (*in.StockQuantity < 0 || *in.StockQuantity > 10_000_000) {
		return invalidProduct("stock_quantity must be between 0 and 10000000")
	}
	if in.Delta != nil && (*in.Delta < -10_000_000 || *in.Delta > 10_000_000) {
		return invalidProduct("delta is out of range")
	}
	if in.MinStockThreshold != nil && *in.MinStockThreshold < 0 {
		return invalidProduct("min_stock_threshold must be non-negative")
	}
	return nil
}

// mapProductDBError converts constraint violations into domain errors.
func mapProductDBError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		switch pgErr.Code {
		case "23505":
			return ErrDuplicateProduct
		case "23503":
			return ErrInvalidReference
		case "22001":
			return invalidProduct("a text field is too long")
		}
	}
	return err
}

// ErrDuplicateTaxonomy marks a category, brand or vehicle that already exists.
var ErrDuplicateTaxonomy = errors.New("name, slug, code or specification already exists")

func mapTaxonomyDBError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" {
		return ErrDuplicateTaxonomy
	}
	return err
}
