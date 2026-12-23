/**
 * MAPPERS: the API's showroom and enquiry JSON (money in integer paise) → the app's models
 * (rupees). Pure functions, so every shape change is caught by a unit test.
 */
import { SHOWROOM_BADGES } from "./models";
import type {
  CarVariant,
  ContactLinks,
  Enquiry,
  EnquiryReceipt,
  Showroom,
  ShowroomComparison,
  ShowroomBadge,
  ShowroomHighlight,
} from "./models";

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

export type ApiEnquiry = {
  id: string;
  showroomId: string;
  showroomName: string;
  variantId: string;
  variantName: string;
  preferredContact: Enquiry["preferredContact"];
  message: string | null;
  status: Enquiry["status"];
  createdAt: string;
};

export type ApiEnquiryReceipt = {
  enquiry: { id: string };
  showroom: { name: string };
  contactLinks: { call: string; whatsapp: string | null; email: string | null };
};

const toRupees = (paise: number) => Math.round(paise / 100);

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

export function toEnquiry(api: ApiEnquiry): Enquiry {
  return {
    id: api.id,
    showroomId: api.showroomId,
    showroomName: api.showroomName,
    variantId: api.variantId,
    variantName: api.variantName,
    preferredContact: api.preferredContact,
    message: api.message,
    status: api.status,
    createdAt: api.createdAt,
  };
}

/**
 * Only links that open a phone call, WhatsApp or an email are ever put in an href. Anything
 * else (a `javascript:` URL, another site) is dropped, even if the API were to send it.
 */
const SAFE_LINK = {
  call: /^tel:\+?[0-9]{6,15}$/,
  whatsapp: /^https:\/\/wa\.me\/[0-9]{6,15}(\?text=[A-Za-z0-9%._~!*'()-]*)?$/,
  email: /^mailto:[^\s<>"]+$/,
} as const;

export function safeContactLinks(links: ApiEnquiryReceipt["contactLinks"]): ContactLinks {
  const keep = (kind: keyof typeof SAFE_LINK, link: string | null) =>
    link !== null && SAFE_LINK[kind].test(link) ? link : null;
  return {
    call: keep("call", links.call),
    whatsapp: keep("whatsapp", links.whatsapp),
    email: keep("email", links.email),
  };
}

export function toEnquiryReceipt(api: ApiEnquiryReceipt): EnquiryReceipt {
  return {
    enquiryId: api.enquiry.id,
    reference: api.enquiry.id.slice(0, 8).toUpperCase(),
    showroomName: api.showroom.name,
    links: safeContactLinks(api.contactLinks),
  };
}
