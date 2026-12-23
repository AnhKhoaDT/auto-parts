package order

import "testing"

func TestB2BFlagAndSellerRoleIsolation(t *testing.T) {
	if isGarageEligible(false, "GARAGE") {
		t.Fatal("GARAGE must not be eligible when B2B wholesale flag is false")
	}
	if !isGarageEligible(true, "GARAGE") {
		t.Fatal("GARAGE must be eligible when B2B wholesale flag is true")
	}
	if isGarageEligible(true, "SELLER") {
		t.Fatal("SELLER must never receive GARAGE wholesale eligibility")
	}
	if isGarageEligible(true, "CUSTOMER") {
		t.Fatal("CUSTOMER must never receive GARAGE wholesale eligibility")
	}
	if got := pickPrice(isGarageEligible(true, "SELLER"), 250000, 180000); got != 250000 {
		t.Fatalf("SELLER got wholesale price %d, want retail 250000", got)
	}
	if got := pickPrice(isGarageEligible(false, "GARAGE"), 250000, 180000); got != 250000 {
		t.Fatalf("GARAGE with B2B disabled got %d, want retail 250000", got)
	}
	if got := pickPrice(isGarageEligible(true, "GARAGE"), 250000, 180000); got != 180000 {
		t.Fatalf("GARAGE with B2B enabled got %d, want wholesale 180000", got)
	}
}
