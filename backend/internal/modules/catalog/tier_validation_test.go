package catalog

import "testing"

func TestValidateTier(t *testing.T) {
	ok := UpsertProductTierInput{RetailPrice: 100, WholesalePrice: 90, StockQuantity: 1}
	if err := validateTier(ok); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []UpsertProductTierInput{{}, {RetailPrice: -1}, {RetailPrice: 100, WholesalePrice: 101}, {RetailPrice: 100, StockQuantity: -1}} {
		if validateTier(bad) == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
}
