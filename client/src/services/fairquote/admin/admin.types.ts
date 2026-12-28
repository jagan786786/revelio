import type { OwnerType, TaxRule, RuleCharge } from "../pricing/pricing.types";
import type { CarDetails, CarPhoto } from "../browse/browse.types";
import type { FUELS, TRANSMISSIONS } from "../catalogue/catalogue.types";
import type { AdminEnquiry, EnquiryStatus } from "../enquiries/enquiries.types";
import type { InsuranceDetails } from "../market/market.types";
import type { Role } from "@/lib/roles";

/** A new manufacturer price an admin publishes (rupees, as typed). */
export type NewExShowroomPrice = {
  variantId: string;
  stateCode: string;
  amountRupees: number;
  effectiveFrom: string;
  source: string;
  sourceUrl: string | null;
};

/** What the API stored: the new price, and the one it closed, if any. */
export type PublishedExShowroomPrice = {
  id: number;
  variantId: string;
  stateCode: string;
  amountRupees: number;
  validFrom: string;
  supersededId: number | null;
};

export const OFFER_SOURCES = ["dealer_quote", "mystery_shop", "buyer_report"] as const;
export type OfferSource = (typeof OFFER_SOURCES)[number];

export const OFFER_CHARGE_CODES = [
  "ex_showroom",
  "road_tax",
  "road_safety_cess",
  "registration",
  "hsrp",
  "smart_card",
  "tcs",
  "hypothecation",
  "insurance",
  "accessories",
  "handling",
  "extended_warranty",
] as const;
export type OfferChargeCode = (typeof OFFER_CHARGE_CODES)[number];
/** The API refuses a quote without these. */
export const REQUIRED_OFFER_CHARGES: readonly OfferChargeCode[] = [
  "ex_showroom",
  "road_tax",
  "registration",
  "insurance",
];

export const BENEFIT_KINDS = [
  "cash_discount",
  "exchange_bonus",
  "corporate_discount",
  "accessories",
  "extended_warranty",
  "free_service",
  "insurance_addon",
  "other",
] as const;
export type BenefitKind = (typeof BENEFIT_KINDS)[number];

/** A showroom's quote, as an admin records it (amounts in rupees). */
export type NewShowroomOffer = {
  showroomId: string;
  variantId: string;
  /** Who the proforma was made for: road tax depends on it. */
  ownerType: OwnerType;
  effectiveFrom: string;
  collectedOn: string;
  source: OfferSource;
  waitingDays: number | null;
  /** What the insurance on it covers; null = the quote doesn't say. */
  insurance: InsuranceDetails | null;
  notes: string | null;
  charges: { code: OfferChargeCode; amountRupees: number }[];
  benefits: {
    kind: BenefitKind;
    description: string;
    valueRupees: number;
    conditions: string | null;
  }[];
};

export type PublishedShowroomOffer = { id: number; supersededId: number | null };

/** What the admin screens work with. Amounts in rupees; dates as YYYY-MM-DD. */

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

/** Which recorded quotes to list. */
export type QuoteQuery = { showroomId: string | null; toReview: boolean };

export type QuoteAge = "fresh" | "old" | "hidden";

export type QuoteRecord = Version & {
  showroomId: string;
  showroomName: string;
  variantId: string;
  variantName: string;
  ownerType: OwnerType;
  waitingDays: number | null;
  insurance: InsuranceDetails | null;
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
  /** Goes up with every change; a decision is for the version the reviewer saw. */
  version: number;
  /** Null = nobody has decided yet, so buyers don't see it. */
  review: ReviewDecision | null;
  visibility: QuoteVisibility;
  /** The last day buyers see it, if approved: it ends, or is too old to trust. */
  shownUntil: string;
};

export type ReviewDecision = "approved" | "rejected";
/** Whether buyers see a quote today, and if not, why. */
export type QuoteVisibility =
  "visible" | "withdrawn" | "waiting_for_review" | "rejected" | "upcoming" | "expired" | "too_old";

export type QuoteDecision =
  | { decision: "approved"; evidenceRef: string; reason: string | null }
  | { decision: "rejected"; evidenceRef: string | null; reason: string };

/** For reviewers only: the evidence is private. */
export type QuoteReview = {
  id: number;
  offerId: number;
  reviewedVersion: number;
  decision: ReviewDecision;
  reviewerId: string;
  reviewedAt: string;
  evidenceRef: string | null;
  reason: string | null;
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
  "showroomId" | "variantId" | "ownerType" | "effectiveFrom"
> & { reason: string };

export type ImportStep = {
  save: boolean;
  confirmUnusual: boolean;
  /**
   * Prices only, by row: the approval from the last report, for a row the admin said yes to.
   * Each fits one row, amount and earlier price; if any of them has changed, it asks again.
   */
  approvals?: (string | null)[];
};

export type ImportReport = {
  saved: boolean;
  rows: { ok: boolean; problem: string | null; unusual: boolean; approval?: string | null }[];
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
  events: {
    id: number;
    action: string;
    by: string;
    at: string;
    details: Record<string, unknown>;
  }[];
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
  quotesToReview: Attention<AgedQuote>;
  /** Tax rules nobody has compared with the authority's text. */
  unreviewedRules: Attention<{ id: number; component: string; place: string; source: string }>;
  /** Cars on sale that some buyers get no price for, because a rule is missing or doubled. */
  casesWithoutRule: Attention<{
    variantId: string;
    name: string;
    stateCode: string;
    problem: string;
  }>;
  /** Since when the oldest undelivered notification is due; null = none waits. */
  oldestPendingAt: string | null;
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
  /** Null until somebody has filled them in. */
  details: CarDetails | null;
  /** The photo of its model: every variant shows it. */
  photo: CarPhoto | null;
  /** States with a price for it today. */
  pricedIn: string[];
};
/** A photo, or a 360° view, for the model of a car. */
export type NewCarPhoto = Pick<
  CarPhoto,
  "view" | "part" | "frames" | "author" | "licence" | "sourceUrl"
> & {
  carId: string;
  /** JPEG, as base64. */
  image: string;
  /** Who allowed it, and when. For us, never shown to buyers. */
  permission: string | null;
};
export type CarChanges = Pick<AdminCar, "id" | "name" | "fuel" | "transmission" | "isActive"> & {
  /** Left out: what is stored stays. */
  details?: CarDetails;
};

export type Rto = {
  code: string;
  stateCode: string;
  name: string;
  district: string;
  /** The city buyers know it by, where several districts are one. */
  city: string | null;
};
export type Pincode = {
  pincode: string;
  rtoCode: string;
  locality: string;
  latitude: number | null;
  longitude: number | null;
};
export type Areas = { states: { code: string; name: string }[]; rtos: Rto[]; pincodes: Pincode[] };

export type NewTaxRule = Pick<
  TaxRule,
  "jurisdiction" | "component" | "conditions" | "charge" | "sourceReference" | "notes"
> & {
  issuingAuthority: string;
  effectiveFrom: string;
  effectiveUntil: string | null;
  isException: boolean;
};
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
  issuingAuthority: string;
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
  "price_report",
  "area",
  "tax_rule",
  "insurance_band",
  "team_member",
  "dealer",
  "test_drive",
  "market_review",
  "purchase_report",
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
