/** A tax rule in words an admin can check against a government notice. */
import { formatLakhs, formatRupees } from "@/lib/format";
import type { RuleCharge, TaxRule } from "@/services/fairquote";

const COMPONENT: Record<string, string> = {
  road_tax: "Road tax",
  road_safety_cess: "Road safety cess",
  registration: "Registration fee",
  hsrp: "Number plates (HSRP)",
  smart_card: "RC smart card",
  tcs: "TCS",
  hypothecation: "Hypothecation (loan)",
};
export const componentLabel = (component: string) => COMPONENT[component] ?? component;

export const describeCharge = (charge: RuleCharge) =>
  charge.kind === "percent"
    ? `${String(charge.percent)}% of ex-showroom`
    : formatRupees(charge.rupees);

/** "Individual buyers · ₹10 L up to ₹20 L"; "Every car and buyer" without conditions. */
export function describeConditions({ conditions, jurisdiction }: TaxRule): string {
  const { priceMinRupees: min, priceMaxRupees: max, fuels, ownerType, paymentMode } = conditions;
  const parts = [
    jurisdiction.level === "country" && "All of India",
    jurisdiction.level === "rto" && `Only ${jurisdiction.code}`,
    fuels && `${fuels.join(", ")} cars`,
    ownerType && (ownerType === "company" ? "companies" : "individual buyers"),
    paymentMode && (paymentMode === "loan" ? "bought on a loan" : "paid in cash"),
    max !== null && min === 0 && `under ${formatLakhs(max)}`,
    max !== null && min > 0 && `${formatLakhs(min)} up to ${formatLakhs(max)}`,
    max === null && min > 0 && `${formatLakhs(min)} and above`,
  ].filter((part): part is string => typeof part === "string");
  const text = parts.length === 0 ? "every car and buyer" : parts.join(" · ");
  return text[0]!.toUpperCase() + text.slice(1);
}
