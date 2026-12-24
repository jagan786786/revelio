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
