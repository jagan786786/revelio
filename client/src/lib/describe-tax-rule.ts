/** A tax rule in words an admin can check against a government notice. */
import { formatLakhs, formatRupees } from "@/lib/format";
import type { RuleCharge, TaxRule } from "@/services/fairquote";

const COMPONENT = {
  road_tax: "Road tax",
  road_safety_cess: "Road safety cess",
  registration: "Registration fee",
  hsrp: "Number plates (HSRP)",
  smart_card: "RC smart card",
  tcs: "TCS",
  hypothecation: "Hypothecation (loan)",
};
export const CHARGE_COMPONENTS = Object.keys(COMPONENT);
export const componentLabel = (component: string) =>
  (COMPONENT as Record<string, string>)[component] ?? component;

export const describeCharge = (charge: RuleCharge) =>
  charge.kind === "percent"
    ? `${String(charge.percent)}% of ex-showroom`
    : formatRupees(charge.rupees);

const BUYER: Record<string, string> = {
  individual: "first cars",
  individual_additional: "second cars",
  company: "company cars",
};

/** "First cars · ₹10 L up to ₹20 L"; "Every car and buyer" without conditions. */
export function describeConditions({
  conditions,
  jurisdiction,
}: Pick<TaxRule, "conditions" | "jurisdiction">): string {
  const { priceMinRupees: min, priceMaxRupees: max, fuels, ownerType, paymentMode } = conditions;
  const parts = [
    jurisdiction.level === "country" && "All of India",
    jurisdiction.level === "rto" && `Only ${jurisdiction.code}`,
    fuels && `${fuels.join(", ")} cars`,
    ownerType && (BUYER[ownerType] ?? ownerType),
    paymentMode && (paymentMode === "loan" ? "bought on a loan" : "paid in cash"),
    max !== null && min === 0 && `under ${formatLakhs(max)}`,
    max !== null && min > 0 && `${formatLakhs(min)} up to ${formatLakhs(max)}`,
    max === null && min > 0 && `${formatLakhs(min)} and above`,
  ].filter((part): part is string => typeof part === "string");
  const text = parts.length === 0 ? "every car and buyer" : parts.join(" · ");
  return text[0]!.toUpperCase() + text.slice(1);
}
