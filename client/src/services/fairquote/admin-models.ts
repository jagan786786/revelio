/** What the admin screens work with. Amounts in rupees; dates as YYYY-MM-DD. */
import type { Role } from "@/lib/roles";
import type {
  AdminEnquiry,
  BenefitKind,
  EnquiryStatus,
  FUELS,
  NewShowroomOffer,
  OfferSource,
  TRANSMISSIONS,
} from "./models";

/** A page of a list that keeps growing; `nextAfter` asks for the next one. */
export type Page<T, Id = number> = { items: T[]; nextAfter: Id | null };

export type VersionState = "current" | "upcoming" | "past" | "withdrawn";

type Version = {
  id: number;
  state: VersionState;
  validFrom: string;
  /** First day it no longer applies; null = open-ended. */
  validUntil: string | null;
  createdAt: string;
  withdrawnReason: string | null;
};

export type PriceRecord = Version & {
  variantId: string;
  variantName: string;
  stateCode: string;
  amountRupees: number;
  source: string;
  sourceUrl: string | null;
};

export type QuoteAge = "fresh" | "old" | "hidden";

export type QuoteRecord = Version & {
  showroomId: string;
  showroomName: string;
  variantId: string;
  variantName: string;
  waitingDays: number | null;
  source: OfferSource;
  collectedOn: string;
  notes: string | null;
  charges: NewShowroomOffer["charges"];
  benefits: {
    kind: BenefitKind;
    description: string;
    valueRupees: number;
    conditions: string | null;
  }[];
  age: QuoteAge;
};

/** An admin's yes to an amount that looks wrong. */
export type Confirmation = {
  confirmUnusual: boolean;
  /** The warning they read. If the API's has changed since, it asks again. */
  reviewedWarning?: string;
};

export type PriceCorrection = {
  amountRupees: number;
  source: string;
  sourceUrl: string | null;
  reason: string;
} & Partial<Confirmation>;

export type QuoteCorrection = Omit<
  NewShowroomOffer,
  "showroomId" | "variantId" | "effectiveFrom"
> & { reason: string };

export type ImportStep = {
  save: boolean;
  confirmUnusual: boolean;
  /** By row: the warning the admin read (null = none). */
  reviewedWarnings?: (string | null)[];
};

export type ImportReport = {
  saved: boolean;
  rows: { ok: boolean; problem: string | null; unusual: boolean }[];
};

export const CLOSE_REASONS = [
  "bought",
  "not_interested",
  "no_answer",
  "duplicate",
  "other",
] as const;
export type CloseReason = (typeof CLOSE_REASONS)[number];

export type InboxQuery = {
  status: EnquiryStatus | null;
  search: string | null;
  showroomId: string | null;
};

export type EnquiryDetail = {
  enquiry: AdminEnquiry;
  notes: { id: number; body: string; by: string; at: string }[];
  events: { id: number; action: string; by: string; at: string }[];
};

type Attention<T> = { total: number; items: T[] };
export type AgedQuote = {
  id: number;
  showroomId: string;
  showroomName: string;
  variantName: string;
  collectedOn: string;
};
export type AdminOverview = {
  newEnquiries: { total: number; oldestAt: string | null };
  oldQuotes: Attention<AgedQuote>;
  hiddenQuotes: Attention<AgedQuote>;
  showroomsWithoutQuote: Attention<{ id: string; name: string; area: string }>;
  carsWithoutPrice: Attention<{ id: string; name: string }>;
  undelivered: number;
  quoteAge: { oldAfterDays: number; hiddenAfterDays: number };
};

export type AdminCar = {
  id: string;
  brand: string;
  model: string;
  name: string;
  fuel: (typeof FUELS)[number];
  transmission: (typeof TRANSMISSIONS)[number];
  isActive: boolean;
  /** States with a price for it today. */
  pricedIn: string[];
};
export type CarChanges = Pick<AdminCar, "id" | "name" | "fuel" | "transmission" | "isActive">;

export type Rto = { code: string; stateCode: string; name: string; district: string };
export type Pincode = {
  pincode: string;
  rtoCode: string;
  locality: string;
  latitude: number | null;
  longitude: number | null;
};
export type Areas = { states: { code: string; name: string }[]; rtos: Rto[]; pincodes: Pincode[] };

/** A share of the ex-showroom price (percent), or a fixed amount in rupees. */
export type RuleCharge = { kind: "percent"; percent: number } | { kind: "fixed"; rupees: number };
export type TaxRule = {
  id: number;
  jurisdiction: { level: "country" | "state" | "rto"; code: string };
  component: string;
  conditions: {
    priceMinRupees: number;
    priceMaxRupees: number | null;
    fuels: string[] | null;
    ownerType: string | null;
    paymentMode: string | null;
  };
  charge: RuleCharge;
  validFrom: string;
  validUntil: string | null;
  sourceReference: string;
  notes: string | null;
  replacesId: number | null;
  /** A newer version takes over from it. */
  replaced: boolean;
  /** Wins over the usual rules it overlaps, like a waiver. */
  isException: boolean;
  /** Added on this page, so it can be taken back. */
  added: boolean;
};
/** A rule as buyers may read it. */
export type RuleInForce = Omit<TaxRule, "replacesId" | "replaced" | "added" | "notes">;
export type RulesInForce = {
  rules: RuleInForce[];
  insurance: { lowPercent: number; highPercent: number; source: string } | null;
};
export type NewTaxRule = Pick<
  TaxRule,
  "jurisdiction" | "component" | "conditions" | "charge" | "sourceReference" | "notes"
> & { effectiveFrom: string; effectiveUntil: string | null; isException: boolean };
export type NewState = {
  code: string;
  name: string;
  lowPercent: number;
  highPercent: number;
  source: string;
};
/** Files with many rows; quotes have their own (see importQuotes). */
export type ImportKind = "cars" | "showrooms" | "pincodes" | "ex-showroom-prices";
export type InsuranceBand = {
  id: number;
  stateCode: string;
  lowPercent: number;
  highPercent: number;
  validFrom: string;
  validUntil: string | null;
  source: string;
};
export type RulePreview = {
  place: { pincode: string; locality: string } | null;
  asOf: string;
  changes: { carId: string; carName: string; beforeRupees: number; afterRupees: number }[];
  unchanged: number;
};
export type RuleReplacement = {
  charge: RuleCharge;
  effectiveFrom: string;
  /** undefined: ends when the old version would have. null: never ends. */
  effectiveUntil?: string | null;
  sourceReference: string;
  notes: string | null;
};
export type NewInsuranceBand = Omit<InsuranceBand, "id" | "validFrom" | "validUntil"> & {
  effectiveFrom: string;
};

export type StaffRole = Exclude<Role, "user">;
export type TeamMember = { userId: string; name: string; email: string; role: Role };

export const ACTIVITY_ENTITIES = [
  "price",
  "quote",
  "showroom",
  "car",
  "enquiry",
  "area",
  "tax_rule",
  "insurance_band",
  "team_member",
] as const;
export type ActivityEntity = (typeof ACTIVITY_ENTITIES)[number];
export type ActivityEntry = {
  id: number;
  by: string;
  action: string;
  entity: ActivityEntity;
  entityId: string;
  details: Record<string, unknown>;
  at: string;
};
