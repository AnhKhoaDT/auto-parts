package order

import (
	"math"
	"math/big"
	"sort"

	"github.com/google/uuid"
)

// SellerGroup holds line items belonging to one seller in a multi-vendor checkout.
type SellerGroup struct {
	SellerID uuid.UUID
	Items    []OrderItem
	Subtotal int64
}

// GroupItemsBySeller partitions priced order items by SellerID in deterministic order.
func GroupItemsBySeller(items []OrderItem) []SellerGroup {
	bySeller := make(map[uuid.UUID][]OrderItem)
	subtotals := make(map[uuid.UUID]int64)
	for _, it := range items {
		bySeller[it.SellerID] = append(bySeller[it.SellerID], it)
		subtotals[it.SellerID] += it.UnitPrice * int64(it.Quantity)
	}
	ids := make([]uuid.UUID, 0, len(bySeller))
	for id := range bySeller {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(i, j int) bool { return ids[i].String() < ids[j].String() })

	groups := make([]SellerGroup, 0, len(ids))
	for _, id := range ids {
		groups = append(groups, SellerGroup{
			SellerID: id,
			Items:    bySeller[id],
			Subtotal: subtotals[id],
		})
	}
	return groups
}

// AllocateDiscount distributes totalDiscount proportionally and assigns rounding remainder to the last group.
func AllocateDiscount(subtotals []int64, totalDiscount int64) []int64 {
	n := len(subtotals)
	out := make([]int64, n)
	if n == 0 || totalDiscount <= 0 {
		return out
	}
	var sum int64
	for _, s := range subtotals {
		if s > 0 {
			sum += s
		}
	}
	if sum <= 0 {
		return out
	}
	if totalDiscount > sum {
		totalDiscount = sum
	}
	bigDiscount := big.NewInt(totalDiscount)
	bigSum := big.NewInt(sum)
	var allocated int64
	for i := 0; i < n-1; i++ {
		if subtotals[i] <= 0 {
			continue
		}
		shareBig := new(big.Int).Mul(bigDiscount, big.NewInt(subtotals[i]))
		shareBig.Quo(shareBig, bigSum)
		share := shareBig.Int64()
		if share > subtotals[i] {
			share = subtotals[i]
		}
		out[i] = share
		allocated += share
	}
	last := totalDiscount - allocated
	if last < 0 {
		last = 0
	}
	if last > subtotals[n-1] {
		last = subtotals[n-1]
	}
	out[n-1] = last
	return out
}

// ComputeCommission computes rounded minor-unit commission from amount and percentage rate.
func ComputeCommission(amount int64, ratePercent float64) int64 {
	if amount <= 0 || ratePercent <= 0 {
		return 0
	}
	return int64(math.Round(float64(amount) * ratePercent / 100.0))
}
