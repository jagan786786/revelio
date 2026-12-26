/** The charges and extras of a dealer’s quote, in words. */
import type { BenefitKind, OfferChargeCode } from "@/services/fairquote";

export const chargeLabel: Record<OfferChargeCode, string> = {
  ex_showroom: "Ex-showroom price",
  road_tax: "Road tax",
  road_safety_cess: "Road safety cess",
  registration: "Registration",
  hsrp: "HSRP number plates",
  smart_card: "Smart card",
  tcs: "TCS",
  hypothecation: "Hypothecation",
  insurance: "Insurance",
  accessories: "Accessories",
  handling: "Handling / logistics",
  extended_warranty: "Extended warranty",
};

export const benefitLabel: Record<BenefitKind, string> = {
  cash_discount: "Cash discount",
  exchange_bonus: "Exchange bonus",
  corporate_discount: "Corporate discount",
  accessories: "Free accessories",
  extended_warranty: "Extended warranty",
  free_service: "Free service",
  insurance_addon: "Insurance add-on",
  other: "Other",
};
