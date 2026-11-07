const rupeeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** ₹18,20,000 */
export const formatRupees = (value: number) => rupeeFormatter.format(value);

/** ₹18.2 L for amounts of a lakh or more, otherwise the full figure. */
export function formatLakhs(value: number) {
  if (value < 100_000) return formatRupees(value);
  const lakhs = value / 100_000;
  return `₹${lakhs.toFixed(lakhs % 1 === 0 ? 0 : 1)} L`;
}

/** ₹18.2 L – ₹18.3 L */
export const formatLakhRange = (low: number, high: number) =>
  `${formatLakhs(low)} – ${formatLakhs(high)}`;
