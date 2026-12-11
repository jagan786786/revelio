// Package money holds the two numeric types every price calculation uses.
//
// Amounts are integer paise and rates are integer basis points, so no calculation ever
// touches a float. A float cannot represent 0.1 exactly; across a lakh-rupee invoice those
// errors show up as a rupee that does not add up, which is exactly what a buyer comparing
// a dealer's proforma would notice.
package money

import (
	"fmt"
	"strconv"
	"strings"
)

// Paise is an amount of Indian rupees in paise (1 rupee = 100 paise).
type Paise int64

// BasisPoints is a rate in hundredths of a percent: 1,400 bps = 14%.
type BasisPoints int64

const (
	paisePerRupee  = 100
	basisPointsMax = 10_000 // 100%
)

// FromRupees converts whole rupees to paise.
func FromRupees(rupees int64) Paise { return Paise(rupees * paisePerRupee) }

// Rupees returns the whole-rupee part of p, truncated toward zero.
func (p Paise) Rupees() int64 { return int64(p) / paisePerRupee }

// RoundToRupee rounds p to the nearest whole rupee, halves away from zero. Statutory
// charges in India are collected in whole rupees.
func (p Paise) RoundToRupee() Paise {
	return Paise(divRoundHalfAway(int64(p), paisePerRupee) * paisePerRupee)
}

// Percent returns rate applied to p, rounded to the nearest paisa (halves away from zero).
func (p Paise) Percent(rate BasisPoints) Paise {
	return Paise(divRoundHalfAway(int64(p)*int64(rate), basisPointsMax))
}

// String formats p with Indian digit grouping, for example "₹12,34,567.50".
func (p Paise) String() string {
	sign := ""
	value := int64(p)
	if value < 0 {
		sign = "-"
		value = -value
	}
	return fmt.Sprintf("%s₹%s.%02d", sign, groupIndian(value/paisePerRupee), value%paisePerRupee)
}

// String formats r as a percentage without trailing zeros, for example "14%" or "2.49%".
func (r BasisPoints) String() string {
	whole := int64(r) / 100
	fraction := int64(r) % 100
	if fraction < 0 {
		fraction = -fraction
	}
	if fraction == 0 {
		return strconv.FormatInt(whole, 10) + "%"
	}
	return strings.TrimRight(fmt.Sprintf("%d.%02d", whole, fraction), "0") + "%"
}

// divRoundHalfAway divides n by a positive d, rounding halves away from zero.
func divRoundHalfAway(n, d int64) int64 {
	if n >= 0 {
		return (n + d/2) / d
	}
	return -((-n + d/2) / d)
}

// groupIndian groups digits as Indians write them: the last three, then pairs (12,34,567).
func groupIndian(n int64) string {
	digits := strconv.FormatInt(n, 10)
	if len(digits) <= 3 {
		return digits
	}
	head, tail := digits[:len(digits)-3], digits[len(digits)-3:]
	var groups []string
	for len(head) > 2 {
		groups = append([]string{head[len(head)-2:]}, groups...)
		head = head[:len(head)-2]
	}
	groups = append([]string{head}, groups...)
	return strings.Join(groups, ",") + "," + tail
}
