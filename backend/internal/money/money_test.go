package money

import "testing"

func TestPercent(t *testing.T) {
	tests := []struct {
		name string
		base Paise
		rate BasisPoints
		want Paise
	}{
		{"whole percent", FromRupees(10_00_000), 1_400, FromRupees(1_40_000)},
		{"fractional percent", FromRupees(16_95_000), 249, 4_220_550},
		{"rounds half away from zero", 1, 5_000, 1},
		{"rounds down below half", 1, 4_999, 0},
		{"zero rate", FromRupees(5_00_000), 0, 0},
		{"negative base", -1, 5_000, -1},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := tt.base.Percent(tt.rate); got != tt.want {
				t.Errorf("Percent(%d, %d) = %d, want %d", tt.base, tt.rate, got, tt.want)
			}
		})
	}
}

func TestRoundToRupee(t *testing.T) {
	tests := []struct {
		in, want Paise
	}{
		{12_349, 12_300},
		{12_350, 12_400},
		{12_300, 12_300},
		{-12_350, -12_400},
	}
	for _, tt := range tests {
		if got := tt.in.RoundToRupee(); got != tt.want {
			t.Errorf("RoundToRupee(%d) = %d, want %d", tt.in, got, tt.want)
		}
	}
}

func TestPaiseString(t *testing.T) {
	tests := []struct {
		in   Paise
		want string
	}{
		{0, "₹0.00"},
		{FromRupees(999), "₹999.00"},
		{FromRupees(1_000), "₹1,000.00"},
		{FromRupees(12_34_567) + 50, "₹12,34,567.50"},
		{FromRupees(1_23_45_67_890), "₹1,23,45,67,890.00"},
		{-FromRupees(1_500), "-₹1,500.00"},
	}
	for _, tt := range tests {
		if got := tt.in.String(); got != tt.want {
			t.Errorf("String(%d) = %q, want %q", tt.in, got, tt.want)
		}
	}
}

func TestBasisPointsString(t *testing.T) {
	tests := []struct {
		in   BasisPoints
		want string
	}{
		{1_400, "14%"},
		{249, "2.49%"},
		{250, "2.5%"},
		{0, "0%"},
	}
	for _, tt := range tests {
		if got := tt.in.String(); got != tt.want {
			t.Errorf("String(%d) = %q, want %q", tt.in, got, tt.want)
		}
	}
}
