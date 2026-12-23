import type { CloseReason } from "./admin-models";

/**
 * MODELS: the shapes every page works with (cars, prices, showrooms, quote checks).
 * Plain types, no logic. Both the API client and the demo data produce these.
 */
export type CarVariant = {
  id: string;
  brand: string;
  model: string;
  variant: string;
  name: string;
  exShowroom: number;
};

/**
 * How a charge behaves at the showroom:
 * - `fixed`    set by law or the manufacturer — same everywhere
 * - `range`    a market price (insurance) — shop around
 * - `optional` a dealer add-on — you can refuse it
 */
export type ChargeBucket = "fixed" | "range" | "optional";

export const OWNER_TYPES = ["individual", "individual_additional", "company"] as const;
export type OwnerType = (typeof OWNER_TYPES)[number];

export type PaymentMode = "cash" | "loan";

export type PriceLine = {
  id: string;
  label: string;
  dealerAmount: number;
  /** What the line should cost; for a range, its low end. */
  fairAmount: number;
  /** For a range only: its high end. Anything up to it is a fair price. */
  fairHigh?: number;
  /** After an audit: what the server says is above fair (see overchargeFor). */
  overcharge?: number;
  bucket: ChargeBucket;
  source: string;
  explanation: string;
  whatToSay?: string;
};

export type FairPriceInput = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  payment: PaymentMode;
};

/** Who buys, where and how: with the car, everything a fair price depends on. */
export type Purchase = Omit<FairPriceInput, "variantId">;

export type FairPrice = FairPriceInput & {
  variant: CarVariant;
  fixedTotal: number;
  fairLow: number;
  fairHigh: number;
  insuranceLow: number;
  insuranceHigh: number;
  lines: PriceLine[];
  sourceNote: string;
};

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

export type QuoteCheck = {
  lines: PriceLine[];
  fair: FairPrice;
};

export type QuoteSummary = {
  dealerTotal: number;
  /** Sum of every amount above the fair figure, line by line. */
  overcharge: number;
  flaggedLines: PriceLine[];
};

export type ShowroomHighlight = { label: string; tone: "positive" | "negative" | "neutral" };

export const SHOWROOM_BADGES = [
  "best_value",
  "lowest_price",
  "nearest",
  "fastest_delivery",
] as const;
export type ShowroomBadge = (typeof SHOWROOM_BADGES)[number];

export type ShowroomConfidence = "verified" | "estimated";

export type ShowroomContact = { phone: string; whatsapp: string | null; email: string | null };

export type Showroom = {
  id: string;
  name: string;
  area: string;
  distanceKm: number;
  /** What the buyer pays: every charge, less the discount everyone gets. */
  price: number;
  /** `price` less what the extras it includes would cost elsewhere. */
  valuePrice: number;
  /** False when the quote leaves charges out: listed last, never the lowest price. */
  complete: boolean;
  /** How it stands out among the complete quotes; decided where the ranking is. */
  badges: ShowroomBadge[];
  confidence: ShowroomConfidence;
  verifiedDaysAgo?: number;
  highlights: ShowroomHighlight[];
  history: { label: string; amount: number }[];
  /** Live API only: the quote this price comes from, quoted on an enquiry. */
  offerId?: number;
  /** Live API only: how to reach the showroom. */
  contact?: ShowroomContact;
};

export type ShowroomComparison = {
  variant: CarVariant;
  radiusKm: number;
  showrooms: Showroom[];
  sourceNote: string;
};

export type ChargeBucketInfo = {
  id: ChargeBucket;
  title: string;
  shortLabel: string;
  description: string;
  source: string;
};

// --- Enquiries -------------------------------------------------------------------------------

export const CONTACT_CHANNELS = ["call", "whatsapp", "email"] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

/** What a buyer sends a showroom. Contact details go to the API only, never to browser storage. */
export type NewEnquiry = {
  showroomId: string;
  variantId: string;
  offerId: number | null;
  buyerName: string;
  phone: string;
  preferredContact: ContactChannel;
  message: string | null;
};

export type EnquiryStatus = "new" | "sent" | "closed";

export type Enquiry = {
  id: string;
  showroomId: string;
  showroomName: string;
  variantId: string;
  variantName: string;
  preferredContact: ContactChannel;
  message: string | null;
  status: EnquiryStatus;
  createdAt: string;
};

/** Links that open a call, a WhatsApp chat or an email; null when the showroom has none. */
export type ContactLinks = { call: string | null; whatsapp: string | null; email: string | null };

export type EnquiryReceipt = {
  enquiryId: string;
  /** Short reference to quote to the showroom. */
  reference: string;
  showroomName: string;
  links: ContactLinks;
};

// --- Admin: showroom offers ------------------------------------------------------------------

/** A showroom as admins manage it. */
export type AdminShowroom = {
  id: string;
  brand: string;
  name: string;
  address: string;
  area: string;
  pincode: string;
  latitude: number;
  longitude: number;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  openingHours: string | null;
  isActive: boolean;
  /** Goes up with every save; sent back so an edit can't overwrite a newer one. */
  version: number;
};

/**
 * What an admin fills in. The id comes from the name and area when left empty; the map
 * position from the pincode's centre when left null (needed only if the pincode has none).
 */
export type ShowroomInput = Omit<AdminShowroom, "id" | "latitude" | "longitude" | "version"> & {
  id: string | null;
  latitude: number | null;
  longitude: number | null;
};

export const FUELS = ["petrol", "diesel", "cng", "electric", "hybrid"] as const;
export const TRANSMISSIONS = ["manual", "automatic"] as const;

/** A car to add to the catalogue; the id comes from model and name when left empty. */
export type NewCar = {
  id: string | null;
  brand: string;
  model: string;
  name: string;
  fuel: (typeof FUELS)[number];
  transmission: (typeof TRANSMISSIONS)[number];
};

/** One page of the admin inbox; `nextAfter` asks for the next one (null on the last). */
export type InboxPage = { enquiries: AdminEnquiry[]; nextAfter: string | null };

/** An enquiry in the admin inbox: with the buyer's contact details, shared with consent. */
export type AdminEnquiry = Enquiry & {
  buyerName: string;
  phone: string;
  consentedAt: string | null;
  statusChangedAt: string | null;
  closeReason: CloseReason | null;
  /** How to pass it on. */
  showroomContact: { phone: string; whatsapp: string | null; email: string | null };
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
  effectiveFrom: string;
  collectedOn: string;
  source: OfferSource;
  waitingDays: number | null;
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

// --- The signed-in buyer's own data ---------------------------------------------------------

/** One fair-price check the buyer ran (rupees). Same inputs → same id. */
export type SavedPriceCheck = {
  id: string;
  variantId: string;
  variantName: string;
  pincode: string;
  ownerType: FairPriceInput["ownerType"];
  payment: FairPriceInput["payment"];
  fairLow: number;
  fairHigh: number;
  checkedAt: string;
};

export type AppNotification = {
  id: string;
  kind: "enquiry_update" | "new_quote";
  title: string;
  body: string;
  /** An in-app path, or null. */
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationSettings = {
  priceDrops: boolean;
  enquiryUpdates: boolean;
  weeklyDigest: boolean;
  whatsappTips: boolean;
};

/** Everything the API holds about the buyer (GET /v1/me/data). */
export type PersonalDataExport = {
  userId: string;
  exportedAt: string;
  records: Record<string, unknown[]>;
};
