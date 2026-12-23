/**
 * MODEL layer: fair-price domain types and constants. Plain data, no I/O. The engine
 * works on these, the repository produces them and the mapper turns them into JSON.
 */
import type { BasisPoints, Paise } from "../../../shared/utils/money.js";

export const FUEL_TYPES = ["petrol", "diesel", "cng", "electric", "hybrid"] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
export type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";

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

/** Every on-road price has these; a missing rule means our data is incomplete. */
export const REQUIRED_COMPONENTS: ReadonlySet<ChargeComponent> = new Set([
  "road_tax",
  "registration",
]);

export type JurisdictionLevel = "country" | "state" | "rto";

/** Most specific wins: an RTO override beats a state rule, which beats a national one. */
export const JURISDICTION_SPECIFICITY: Record<JurisdictionLevel, number> = {
  country: 0,
  state: 1,
  rto: 2,
};

export type { IsoDate } from "../../../shared/utils/types.js";
import type { IsoDate } from "../../../shared/utils/types.js";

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
  rtoCode: string;
  rtoName: string;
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

export type FairPriceRequest = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  /** The date to price on: a quote's date, or today. */
  asOf: IsoDate;
};

export type PriceLine = {
  component: "ex_showroom" | ChargeComponent;
  label: string;
  amount: Paise;
  /** How the amount was worked out, e.g. "17% of ex-showroom". */
  basis: string;
  source: string;
  /** The rule that produced the line, for auditing. `null` for the ex-showroom price. */
  ruleId: number | null;
};

export type FairPrice = {
  variant: Variant;
  location: Location;
  asOf: IsoDate;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  /** Fixed by the manufacturer or by law: the same at every showroom. */
  fixedLines: PriceLine[];
  fixedTotal: Paise;
  /** Market range for comprehensive insurance with zero-dep: the buyer can shop around. */
  insurance: { low: Paise; high: Paise; source: string };
  onRoad: { low: Paise; high: Paise };
};

/** A new manufacturer price an admin publishes. */
export type NewExShowroomPrice = {
  variantId: string;
  stateCode: string;
  amount: Paise;
  effectiveFrom: IsoDate;
  source: string;
  sourceUrl: string | null;
  /** Who published it: a Clerk user id. */
  createdBy: string;
};

/** The price a new one follows; null when it is the car's first in that state. */
export type PriceBefore = { amount: Paise; validFrom: IsoDate } | null;
/**
 * Looks at a new amount next to the price before it, and throws to refuse. Called with the car
 * locked, so nobody can publish another price between the look and the save.
 */
export type PriceCheck = (before: PriceBefore) => void;

export type PublishedExShowroomPrice = {
  id: number;
  variantId: string;
  stateCode: string;
  amount: Paise;
  validFrom: IsoDate;
  /** The price this one replaced, now ending the day before `validFrom`. */
  supersededId: number | null;
};
