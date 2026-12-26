package catalog

// withFlagDefaults completes the admin switches, so a key never saved still has one meaning everywhere.
func withFlagDefaults(flags map[string]bool) map[string]bool {
	out := map[string]bool{
		"b2b_garage": false, "b2b_fast_quote": true,
		"ai_search": true,
		"forum":     false, "sms_activation": false,
	}
	for key, on := range flags {
		out[key] = on
	}
	return out
}
