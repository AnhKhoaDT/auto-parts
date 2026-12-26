package catalog

import (
	"testing"

	"github.com/google/uuid"
)

func TestValidateImportRow(t *testing.T) {
	zero, negativeStock := 0, -1
	ok := ImportProductRow{SKU: "A1", OEMNumber: "O1", Name: "Pad", RetailPrice: 180000, StockQuantity: &zero, WarrantyMonths: &zero}
	cases := map[string]func(*ImportProductRow){
		"":               func(*ImportProductRow) {},
		"MISSING_FIELDS": func(r *ImportProductRow) { r.SKU = " " },
		"INVALID_PRICE":  func(r *ImportProductRow) { r.RetailPrice = 0 },
		"INVALID_STOCK":  func(r *ImportProductRow) { r.StockQuantity = &negativeStock },
	}
	for want, change := range cases {
		row := ok
		change(&row)
		if got, _ := validateImportRow(row); got != want {
			t.Errorf("got %q, want %q", got, want)
		}
	}
}

func TestMayDeleteMedia(t *testing.T) {
	shop, other := uuid.New(), uuid.New()
	mine := "https://cdn.test/sellers/" + shop.String() + "/a.jpg"
	theirs := "https://cdn.test/sellers/" + other.String() + "/a.jpg"
	if !mayDeleteMedia(mine, shop, true) || mayDeleteMedia(theirs, shop, true) || mayDeleteMedia(theirs, shop, false) {
		t.Error("shop folder rule")
	}
	if mayDeleteMedia("https://cdn.test/products/a.jpg", shop, true) || !mayDeleteMedia("https://cdn.test/products/a.jpg", shop, false) {
		t.Error("shared folder rule")
	}
}
