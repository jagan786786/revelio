const rupeeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** ₹18,20,000 */
export const formatRupees = (value: number) => rupeeFormatter.format(value);

/** ₹18.2 L for amounts of a lakh or more, otherwise the full figure. */
export function formatLakhs(value: number, decimals = 1) {
  if (value < 100_000) return formatRupees(value);
  const lakhs = value / 100_000;
  return `₹${lakhs.toFixed(lakhs % 1 === 0 ? 0 : decimals)} L`;
}

/** "3.4 km"; next door is not "0 km". */
export const sayDistance = (km: number) => (km < 1 ? "Less than 1 km" : `${String(km)} km`);

/** ₹13.60 lakh, ₹1.02 crore: how a car's price is said. */
export function formatCarPrice(value: number) {
  const [amount, unit] = value < 9_995_000 ? [value / 100_000, "lakh"] : [value / 1e7, "crore"];
  return `₹${amount.toFixed(2)} ${unit}`;
}

/**
 * ₹18.2 L – ₹18.3 L. When one decimal would show the same figure twice (₹18.5 L – ₹18.5 L),
 * it uses two, so a range always looks like a range.
 */
export function formatLakhRange(low: number, high: number) {
  const decimals = low !== high && formatLakhs(low) === formatLakhs(high) ? 2 : 1;
  return `${formatLakhs(low, decimals)} – ${formatLakhs(high, decimals)}`;
}

/** A charge's fair amount: one figure, or "₹37,973 to ₹44,073" for a market price. */
export const formatFair = ({ fairAmount, fairHigh }: { fairAmount: number; fairHigh?: number }) =>
  fairHigh !== undefined && fairHigh > fairAmount
    ? `${formatRupees(fairAmount)} to ${formatRupees(fairHigh)}`
    : formatRupees(fairAmount);

/**
 * +914023456706 → "+91 40 2345 6706", +919849012345 → "+91 98490 12345". Area codes have two to four
 * digits, so only the big cities' are set apart; what isn't an Indian number stays as it is.
 */
export function formatPhone(phone: string): string {
  const [, number] = /^\+91(\d{10})$/.exec(phone) ?? [];
  if (!number) return phone;
  if (/^[6-9]/.test(number)) return `+91 ${number.slice(0, 5)} ${number.slice(5)}`;
  if (/^(11|20|22|33|40|44|79|80)/.test(number))
    return `+91 ${number.slice(0, 2)} ${number.slice(2, 6)} ${number.slice(6)}`;
  return `+91 ${number}`;
}
