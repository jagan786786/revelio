import type { OfferSource } from "../admin/admin.types";
import type { OwnerType } from "../pricing/pricing.types";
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
  showroom: {
    id: string;
    name: string;
    area: string;
    location: { latitude: number; longitude: number };
    contact: ApiContact;
  };
  distanceKm: number;
  offer: { id: number; collectedOn: string; source: OfferSource };
  adjustment: {
    quotedFor: OwnerType;
    lines: { label: string; quotedPaise: number; amountPaise: number }[];
  } | null;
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
  priceRange: { completeQuotes: number; lowestPaise: number; highestPaise: number } | null;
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
    adjustment: api.adjustment
      ? {
          quotedFor: api.adjustment.quotedFor,
          lines: api.adjustment.lines.map(({ label, quotedPaise, amountPaise }) => ({
            label,
            difference: toRupees(amountPaise) - toRupees(quotedPaise),
          })),
        }
      : undefined,
    complete: api.complete,
    badges: api.badges.filter(isBadge),
    confidence: api.confidence,
    verifiedDaysAgo: api.confidence === "verified" ? api.daysSinceCollected : undefined,
    source: api.offer.source,
    collectedOn: api.offer.collectedOn,
    highlights,
    history: api.history.map((point) => ({
      label: historyLabel.format(new Date(`${point.validFrom}T00:00:00Z`)),
      amount: toRupees(point.payablePaise),
    })),
    offerId: api.offer.id,
    location: api.showroom.location,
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
    total: api.total,
    priceRange: api.priceRange && {
      completeQuotes: api.priceRange.completeQuotes,
      lowest: toRupees(api.priceRange.lowestPaise),
      highest: toRupees(api.priceRange.highestPaise),
    },
    showrooms: api.showrooms.map(toShowroom),
    sourceNote: `Showroom quotes · FairQuote API · as of ${api.asOf}`,
  };
}
