/** What a policy covers, in words. */
import type { InsuranceAddOn, InsuranceCover, InsuranceDetails } from "@/services/fairquote";

export const coverLabel: Record<InsuranceCover, string> = {
  comprehensive: "Comprehensive",
  third_party: "Third party only",
};
export const addOnLabel: Record<InsuranceAddOn, string> = {
  zero_depreciation: "Zero depreciation",
  engine_protection: "Engine protection",
  return_to_invoice: "Return to invoice",
  consumables: "Consumables",
  roadside_assistance: "Roadside assistance",
  key_loss: "Key loss",
  tyre_protection: "Tyre protection",
  no_claim_bonus: "No claim bonus protection",
};

/** "Comprehensive, 1 year, with Zero depreciation, Key loss" */
export function describeInsurance({ cover, years, addOns }: InsuranceDetails): string {
  const extras = addOns.map((addOn) => addOnLabel[addOn]).join(", ");
  return `${coverLabel[cover]}, ${String(years)} ${years === 1 ? "year" : "years"}, ${extras ? `with ${extras}` : "no add-ons"}`;
}
