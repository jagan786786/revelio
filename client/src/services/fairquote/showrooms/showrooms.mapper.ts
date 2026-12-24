import type { CarVariant } from "../catalogue/catalogue.types";
import { toRupees } from "../http/money";
import {
  SHOWROOM_BADGES,
  type Showroom,
  type ShowroomBadge,
  type ShowroomComparison,
  type ShowroomHighlight,
} from "./showrooms.types";

type ApiContact = {
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
};

export type ApiRankedShowroom = {
  rank: number;
  badges: string[];
  showroom: { id: string; name: string; area: string; contact: ApiContact };
  distanceKm: number;
  offer: { id: number; collectedOn: string };
  pricing: { payablePaise: number; valuePricePaise: number };
  reasons: { tone: ShowroomHighlight["tone"]; text: string }[];
  complete: boolean;
  missingCharges: string[];
  confidence: Showroom["confidence"];
  daysSinceCollected: number;
  history: { validFrom: string; payablePaise: number }[];
};

export type ApiShowroomComparison = {
  variantId: string;
  asOf: string;
  radiusKm: number;
  total: number;
  showrooms: ApiRankedShowroom[];
};

const MAX_HIGHLIGHTS = 4;
const historyLabel = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

const isBadge = (badge: string): badge is ShowroomBadge =>
  (SHOWROOM_BADGES as readonly string[]).includes(badge);

/** One ranked API row → the app's Showroom. */
export function toShowroom(api: ApiRankedShowroom): Showroom {
  const highlights: ShowroomHighlight[] = api.reasons
    .slice(0, MAX_HIGHLIGHTS)
    .map((reason) => ({ label: reason.text, tone: reason.tone }));
  if (!api.complete) {
    highlights.unshift({
      label: `Leaves out ${api.missingCharges.join(", ")}`,
      tone: "negative",
    });
  }
  return {
    id: api.showroom.id,
    name: api.showroom.name,
    area: api.showroom.area,
    distanceKm: api.distanceKm,
    price: toRupees(api.pricing.payablePaise),
    valuePrice: toRupees(api.pricing.valuePricePaise),
    complete: api.complete,
    badges: api.badges.filter(isBadge),
    confidence: api.confidence,
    verifiedDaysAgo: api.confidence === "verified" ? api.daysSinceCollected : undefined,
    highlights,
    history: api.history.map((point) => ({
      label: historyLabel.format(new Date(`${point.validFrom}T00:00:00Z`)),
      amount: toRupees(point.payablePaise),
    })),
    offerId: api.offer.id,
    contact: {
      phone: api.showroom.contact.phone,
      whatsapp: api.showroom.contact.whatsapp,
      email: api.showroom.contact.email,
    },
  };
}

export function toShowroomComparison(
  api: ApiShowroomComparison,
  variant: CarVariant,
): ShowroomComparison {
  return {
    variant,
    radiusKm: api.radiusKm,
    showrooms: api.showrooms.map(toShowroom),
    sourceNote: `Showroom quotes · FairQuote API · as of ${api.asOf}`,
  };
}
