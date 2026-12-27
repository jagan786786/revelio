import type { BasisPoints, Paise } from "../utils/money.js";
import type { OwnerType, PaymentMode } from "../domain/purchase.js";
import type { IsoDate } from "../utils/types.js";

export const FUEL_TYPES = ["petrol", "diesel", "cng", "electric", "hybrid"] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export { OWNER_TYPES, PAYMENT_MODES } from "../domain/purchase.js";
export type { OwnerType, PaymentMode } from "../domain/purchase.js";

/** Statutory charges, in the order they appear on a proforma. */
export const CHARGE_COMPONENTS = [
  "road_tax",
  "road_safety_cess",
  "registration",
  "hsrp",
  "smart_card",
  "tcs",
  "hypothecation",
] as const;
export type ChargeComponent = (typeof CHARGE_COMPONENTS)[number];

export type JurisdictionLevel = "country" | "state" | "rto";

export type { IsoDate } from "../utils/types.js";

export type Variant = {
  id: string;
  brand: string;
  model: string;
  name: string;
  fuel: FuelType;
  transmission: "manual" | "automatic";
};

export type Location = {
  pincode: string;
  locality: string;
  /** Null: nobody has said yet which RTO registers cars there. The state's own rules apply. */
  rtoCode: string | null;
  rtoName: string | null;
  district: string;
  stateCode: string;
  stateName: string;
};

export type ExShowroomPrice = {
  amount: Paise;
  source: string;
  validFrom: IsoDate;
};

export type RuleCharge = { kind: "percent"; rate: BasisPoints } | { kind: "fixed"; amount: Paise };

export type TaxRule = {
  id: number;
  jurisdiction: { level: JurisdictionLevel; code: string };
  component: ChargeComponent;
  /** `null` means "any". Price band is on ex-showroom: min inclusive, max exclusive. */
  conditions: {
    priceMin: Paise;
    priceMax: Paise | null;
    fuels: readonly FuelType[] | null;
    ownerType: OwnerType | null;
    paymentMode: PaymentMode | null;
  };
  charge: RuleCharge;
  priority: number;
  /** Inclusive start, exclusive end (`null` = open-ended). */
  validFrom: IsoDate;
  validTo: IsoDate | null;
  sourceReference: string;
  notes: string | null;
};

export type InsuranceBand = {
  low: BasisPoints;
  high: BasisPoints;
  source: string;
};

export type PricingInput = {
  variant: Variant;
  location: Location;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  asOf: IsoDate;
  exShowroom: ExShowroomPrice;
  /** Candidate rules for the location's jurisdictions. Extra rules are fine; they're filtered. */
  rules: readonly TaxRule[];
  insurance: InsuranceBand;
};
export type InsuranceVersion = {
  id: number;
  stateCode: string;
  low: number;
  high: number;
  validFrom: IsoDate;
  validUntil: IsoDate | null;
  source: string;
};

/** A car at its price in one state on one day, with the rules in force there. */
export type RuleCheckInput = {
  variant: Variant;
  amount: Paise;
  location: Pick<Location, "stateCode" | "stateName" | "rtoCode">;
  rules: readonly TaxRule[];
  asOf: IsoDate;
};
/**
 * What stops us pricing the car for some kind of buyer: a charge with no rule, or two rules that
 * both fit. Empty = every buyer gets a price. Met by the fair-price engine.
 */
export type RuleProblemFinder = (input: RuleCheckInput) => string[];
