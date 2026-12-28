import type { CarPhoto } from "../../../shared/domain/car-photo.js";
import type { CarDetails } from "../../../shared/domain/car-details.js";
import type { Paise } from "../../../shared/utils/money.js";
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  ChargeComponent,
  JurisdictionLevel,
  Variant,
  Location,
} from "../../../shared/domain/pricing.js";
export * from "../../../shared/domain/pricing.js";

/** Every on-road price has these; a missing rule means our data is incomplete. */
export const REQUIRED_COMPONENTS: ReadonlySet<ChargeComponent> = new Set([
  "road_tax",
  "registration",
]);

/** Most specific wins: an RTO override beats a state rule, which beats a national one. */
export const JURISDICTION_SPECIFICITY: Record<JurisdictionLevel, number> = {
  country: 0,
  state: 1,
  rto: 2,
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

export type CarsRequest = {
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
};
export type BudgetRequest = CarsRequest & { budget: Paise };
/** One car on sale in a place. */
export type CarOnSale = {
  variant: Variant;
  exShowroom: Paise;
  onRoad: { low: Paise; high: Paise };
  priceFrom: IsoDate;
  /** Null: nobody has filled them in yet. */
  details: CarDetails | null;
  /** Null: none we may show. */
  photo: CarPhoto | null;
};
export type CarsOnSale = { asOf: IsoDate; location: Location; cars: CarOnSale[] };
export type BudgetMatch = {
  variant: Variant;
  onRoad: { low: Paise; high: Paise };
  /** `partial`: only the low end of the range is within the budget. */
  fit: "full" | "partial";
  /** Since when the car has this ex-showroom price. */
  priceFrom: IsoDate;
};
export type BudgetMatches = { asOf: IsoDate; matches: BudgetMatch[] };
