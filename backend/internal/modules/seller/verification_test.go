package seller

import (
	"testing"
	"time"
)

func TestSubmissionBlockedFromLegalDate(t *testing.T) {
	before, after := verificationRequiredFrom.Add(-time.Second), verificationRequiredFrom
	cases := []struct {
		required, platform bool
		status             string
		now                time.Time
		want               bool
	}{
		{true, false, "PENDING", before, false},
		{true, false, "PENDING", after, true},
		{true, false, "VERIFIED", after, false},
		{true, true, "UNSUBMITTED", after, false},
		{false, false, "UNSUBMITTED", after, false},
	}
	for i, c := range cases {
		if got := submissionBlocked(c.required, c.platform, c.status, c.now); got != c.want {
			t.Errorf("case %d: got %v", i, got)
		}
	}
}

func TestNextHoldGivesNoticeOnlyForIncreases(t *testing.T) {
	now := time.Now()
	cur := FeeState{CurrentRate: 5, configured: 5}
	if rate, until, notify := nextHold(cur, 8, now, 20*24*time.Hour); !notify || *rate != 5 || until.Sub(now) != 20*24*time.Hour {
		t.Error("increase must hold the old rate for 20 days")
	}
	if rate, _, notify := nextHold(cur, 3, now, 20*24*time.Hour); notify || rate != nil {
		t.Error("decrease applies at once")
	}
	old, at := 5.0, now.Add(time.Hour)
	pending := FeeState{CurrentRate: 5, configured: 8, holdRate: &old, holdUntil: &at}
	if _, until, notify := nextHold(pending, 8, now, 20*24*time.Hour); notify || until != &at {
		t.Error("unrelated edits must not restart the notice period")
	}
}

func TestNextHoldWithoutNoticeAppliesAtOnce(t *testing.T) {
	if rate, _, notify := nextHold(FeeState{CurrentRate: 5, configured: 5}, 8, time.Now(), 0); notify || rate != nil {
		t.Error("zero notice days must apply the increase immediately")
	}
}

func TestVerificationValidate(t *testing.T) {
	ok := Verification{LegalType: "INDIVIDUAL", LegalName: "A", IDNumber: "012345678901", TaxCode: "012345678901", Address: "x"}
	if err := ok.validate(); err != nil {
		t.Error(err)
	}
	bad := ok
	bad.IDNumber = "123"
	if bad.validate() == nil {
		t.Error("short citizen id must fail")
	}
}
