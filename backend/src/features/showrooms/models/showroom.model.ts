/**
 * MODEL: showrooms, what they quote, and the evaluation of a quote for a buyer.
 * Plain data, no I/O. Money is integer paise.
 */
import type { Benefit, Charge } from "../../../shared/domain/benefits.js";
import type { InsuranceDetails } from "../../../shared/domain/insurance-package.js";
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { Paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";

export type GeoPoint = { latitude: number; longitude: number };
/** Where a buyer is, and the state that taxes them. */
export type Origin = GeoPoint & { stateCode: string };

export type Showroom = {
  id: string;
  name: string;
  brand: string;
  address: string;
  area: string;
  pincode: string;
  location: GeoPoint;
  contact: { phone: string; whatsapp: string | null; email: string | null; website: string | null };
  openingHours: string | null;
};

export const OFFER_SOURCES = ["dealer_quote", "mystery_shop", "buyer_report"] as const;
export type OfferSource = (typeof OFFER_SOURCES)[number];

export { BENEFIT_KINDS, MONEY_OFF_KINDS } from "../../../shared/domain/benefits.js";
export type OfferCharge = Charge;
export type OfferBenefit = Benefit;

export type ReviewDecision = "approved" | "rejected";

export type ShowroomOffer = {
  id: number;
  showroomId: string;
  variantId: string;
  /** The kind of buyer it was made for: road tax depends on it. */
  ownerType: OwnerType;
  validFrom: IsoDate;
  validUntil: IsoDate | null;
  waitingDays: number | null;
  source: OfferSource;
  collectedOn: IsoDate;
  charges: OfferCharge[];
  benefits: OfferBenefit[];
  /** What its insurance covers; null = the quote doesn't say. */
  insurance: InsuranceDetails | null;
};

/** For a quote made for `quotedFor`: the buyer pays this much more (or less) on this charge. */
export type ChargeDifference = {
  quotedFor: OwnerType;
  code: string;
  label: string;
  /** In paise; negative when the buyer pays less. */
  difference: number;
  /** The other kind doesn't pay this at all, so their quote rightly leaves it out. */
  onlyThisBuyer: boolean;
};

/** What was changed on a quote made for another kind of buyer. */
export type OfferAdjustment = {
  quotedFor: OwnerType;
  lines: { code: string; label: string; quoted: Paise; amount: Paise }[];
};

/** An earlier quote from the same showroom, for the price-over-time line. */
export type OfferHistoryPoint = { validFrom: IsoDate; payable: Paise };

/** A showroom with its offer for the car, as the comparison needs it. */
export type NearbyOffer = {
  showroom: Showroom;
  distanceKm: number;
  offer: ShowroomOffer;
  history: OfferHistoryPoint[];
};

export type ReasonTone = "positive" | "negative" | "neutral";
export type Reason = { tone: ReasonTone; text: string };

export type Confidence = "verified" | "estimated";

/** What a buyer actually faces at one showroom. */
export type OfferEvaluation = {
  /** Sum of every charge line on the quote. */
  quoted: Paise;
  /** Money off that everyone gets (conditional offers are listed, not subtracted). */
  cashDiscount: Paise;
  /** What you pay: quoted − cash discount. */
  payable: Paise;
  /** What the included extras (accessories, warranty, services) would cost elsewhere. */
  includedValue: Paise;
  /** Value price: payable − included value. The fair way to compare showrooms. */
  valuePrice: Paise;
  /** Paid above fair on fixed charges and insurance, beyond the tolerance. */
  overcharge: Paise;
  /** Optional add-ons on the quote that you can refuse. */
  refusable: Paise;
  /** Offers only some buyers get (exchange, corporate). */
  conditionalSavings: OfferBenefit[];
  reasons: Reason[];
  confidence: Confidence;
  daysSinceCollected: number;
  /** Charges the buyer will pay that this quote leaves out (by label). Empty = complete. */
  missingCharges: string[];
  /** False when charges are missing: listed, but ranked after complete quotes, no badges. */
  complete: boolean;
};

export const RANKINGS = ["value", "price", "distance", "delivery"] as const;
export type Ranking = (typeof RANKINGS)[number];

export type Badge = "best_value" | "lowest_price" | "nearest" | "fastest_delivery";

export type RankedOffer = NearbyOffer & {
  evaluation: OfferEvaluation;
  /** Null when the amounts are the quote's own. */
  adjustment: OfferAdjustment | null;
  badges: Badge[];
};

/** The best of all complete quotes that match a search; null where there is none. */
export type Extremes = {
  /** How many quotes these are over. */
  completeOffers: number;
  lowestPayable: Paise | null;
  highestPayable: Paise | null;
  lowestValuePrice: Paise | null;
  nearestKm: number | null;
  fewestWaitingDays: number | null;
};

/** What became of a quote a buyer was told about. */
export type OfferStatus = {
  offerId: number;
  variantId: string;
  showroomName: string;
  status: "available" | "expired" | "withdrawn";
};

export type ComparisonRequest = {
  variantId: string;
  pincode: string;
  radiusKm: number;
  ranking: Ranking;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  asOf?: IsoDate | undefined;
};

export type ShowroomComparison = {
  variantId: string;
  asOf: IsoDate;
  origin: { pincode: string; location: GeoPoint };
  radiusKm: number;
  ranking: Ranking;
  fair: { fixedTotal: Paise; onRoadLow: Paise; onRoadHigh: Paise };
  offers: RankedOffer[];
  /** How many showrooms matched; more than `offers.length` when the list was cut. */
  total: number;
  /** Over EVERY complete quote that matched, not only the ones listed. */
  extremes: Extremes;
};

export type NewShowroomOffer = {
  showroomId: string;
  variantId: string;
  ownerType: OwnerType;
  effectiveFrom: IsoDate;
  waitingDays: number | null;
  source: OfferSource;
  collectedOn: IsoDate;
  notes: string | null;
  charges: OfferCharge[];
  benefits: OfferBenefit[];
  insurance: InsuranceDetails | null;
  createdBy: string;
};

export type PublishedOffer = { id: number; supersededId: number | null };

/** What another feature (enquiries) needs to reach a showroom about a car. */
export type ShowroomContact = {
  showroomId: string;
  showroomName: string;
  variantName: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
};

// --- PORTS: capabilities of other features, wired in container.ts ---------------------------

/** The fair price (met by the fair-price service). */
export type FairPriceForShowrooms = {
  asOf: IsoDate;
  /** The fixed charges every buyer pays for this car here (a quote must include them). */
  fixedLines: { component: string; label: string; amount: Paise }[];
  fixedTotal: Paise;
  onRoad: { low: Paise; high: Paise };
  insurance: { low: Paise; high: Paise };
};
type PricedPurchase = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  asOf?: IsoDate | undefined;
};
export interface FairPriceSource<Fair extends FairPriceForShowrooms = FairPriceForShowrooms> {
  calculate(request: PricedPurchase): Promise<Fair>;
  /** For every kind of buyer we can price; always has the one asked for. */
  calculateByOwner(request: PricedPurchase): Promise<Partial<Record<OwnerType, Fair>>>;
}

/** Line-by-line audit of a quote against a fair price (met by the quote-audit engine). */
export type LineAudit = {
  lines: { code: string; label: string; verdict: string; fairAmount: Paise; overcharge: Paise }[];
  overcharge: Paise;
};
export type LineAuditor<Fair> = (charges: OfferCharge[], fair: Fair) => LineAudit;

/** Stored when a quote is first approved, and announced to buyers afterwards (outbox event). */
export const OFFER_PUBLISHED = "showroom.offer_published";
export type OfferPublished = { offerId: number; showroomId: string; variantId: string };

export type PricesRequest = Omit<PricedPurchase, "variantId" | "asOf">;
/** One showroom's quotes, for this buyer: one per car, the cheapest car first. */
export type ShowroomPrices = {
  showroom: Showroom;
  /** From the buyer; null when we have no position for their pincode. */
  distanceKm: number | null;
  asOf: IsoDate;
  prices: (Omit<RankedOffer, "badges" | "history" | "distanceKm"> & {
    /** What is fair for the car, to put the price beside. */
    fair: { low: Paise; high: Paise };
  })[];
};

/** A showroom near a buyer, and the cars it has a quote for that buyers can see. */
export type ShowroomNearby = { showroom: Showroom; distanceKm: number; variantIds: string[] };
