import type { OfferSource } from "../admin/admin.types";
import type { OwnerType } from "../pricing/pricing.types";
import type { CarVariant } from "../catalogue/catalogue.types";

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
  /**
   * Set when the quote was made for another kind of buyer: what `price` has more (or less) than
   * the quote, because the law charges them differently.
   */
  adjustment?: { quotedFor: OwnerType; lines: { label: string; difference: number }[] };
  /** `price` less what the extras it includes would cost elsewhere. */
  valuePrice: number;
  /** False when the quote leaves charges out: listed last, never the lowest price. */
  complete: boolean;
  /** How it stands out among the complete quotes; decided where the ranking is. */
  badges: ShowroomBadge[];
  confidence: ShowroomConfidence;
  verifiedDaysAgo?: number;
  /** Live API only: what kind of quote this is, and the day we collected it. */
  source?: OfferSource;
  collectedOn?: string;
  highlights: ShowroomHighlight[];
  history: { label: string; amount: number }[];
  /** Live API only: the quote this price comes from, quoted on an enquiry. */
  offerId?: number;
  /** Live API only: where it is, for the map. */
  location?: { latitude: number; longitude: number };
  /** Live API only: how to reach the showroom. */
  contact?: ShowroomContact;
};

/** The cheapest and dearest complete quote (rupees), over every showroom that matched. */
export type PriceRange = { completeQuotes: number; lowest: number; highest: number };

export type ShowroomComparison = {
  variant: CarVariant;
  radiusKm: number;
  /** Showrooms that matched. The list can be shorter: it stops at the API's page size. */
  total: number;
  /** Null when no quote is complete. */
  priceRange: PriceRange | null;
  showrooms: Showroom[];
  sourceNote: string;
};

export type OfferStatus = {
  offerId: number;
  variantId: string;
  showroomName: string;
  status: "available" | "expired" | "withdrawn";
};
