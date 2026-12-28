/**
 * A ShowroomRepository in memory, for service and HTTP tests. Same interface and the same
 * rules as the Postgres one (distance by haversine, one open offer per showroom and car).
 */
import { distanceKm } from "../engine/distance.js";
import { paise, rupees } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import {
  OfferVersionConflictError,
  ShowroomNotFoundError,
  VariantNotSoldHereError,
} from "../errors/showroom.errors.js";
import type { OwnerType } from "../../../shared/domain/purchase.js";
import { adjustFor } from "../engine/buyer-adjustment.js";
import { NO_EXTREMES } from "../engine/ranking.js";
import { MONEY_OFF_KINDS } from "../models/showroom.model.js";
import type {
  ChargeDifference,
  Extremes,
  GeoPoint,
  Origin,
  NearbyOffer,
  NewShowroomOffer,
  OfferCharge,
  OfferStatus,
  PublishedOffer,
  Showroom,
  ShowroomContact,
  ShowroomNearby,
  ShowroomOffer,
} from "../models/showroom.model.js";
import type { ShowroomRepository } from "../repositories/showroom.repository.js";

export const KONDAPUR: GeoPoint = { latitude: 17.4645, longitude: 78.364 };

const base = (insurance: number, extra: Record<string, number> = {}): OfferCharge[] =>
  Object.entries({
    ex_showroom: 15_25_000,
    road_tax: 2_74_500,
    road_safety_cess: 5_000,
    registration: 600,
    hsrp: 1_100,
    smart_card: 200,
    tcs: 15_250,
    insurance,
    ...extra,
  }).map(([code, amount]) => ({ code, amount: rupees(amount) }));

function showroom(id: string, name: string, location: GeoPoint, whatsapp: string | null): Showroom {
  return {
    id,
    name,
    brand: "Mahindra",
    address: `${name}, Hyderabad`,
    area: name.split(" ")[0] ?? name,
    pincode: "500084",
    location,
    contact: { phone: "+914023456700", whatsapp, email: null, website: null },
    openingHours: "Daily 9:00–19:00",
  };
}

/** Near: plain (0 km); cheap: cash discount (≈5 km); value: warranty (≈8 km); far: 60 km. */
export function sampleShowrooms(): { showrooms: Showroom[]; offers: ShowroomOffer[] } {
  const showrooms = [
    showroom("near-motors", "Near Motors", KONDAPUR, "+919849012301"),
    showroom("cheap-motors", "Cheap Motors", { latitude: 17.44, longitude: 78.3489 }, null),
    showroom("value-motors", "Value Motors", { latitude: 17.4968, longitude: 78.3614 }, null),
    showroom("far-motors", "Far Motors", { latitude: 17.0, longitude: 78.0 }, null),
  ];
  const offer = (id: number, showroomId: string, o: Partial<ShowroomOffer>): ShowroomOffer => ({
    id,
    showroomId,
    variantId: "thar-lx-4wd-at",
    ownerType: "individual",
    validFrom: "2026-12-01",
    validUntil: null,
    waitingDays: 21,
    source: "dealer_quote",
    collectedOn: "2026-12-08",
    charges: base(42_500),
    benefits: [],
    insurance: null,
    ...o,
  });
  const offers = [
    offer(1, "near-motors", { charges: base(42_500, { handling: 10_000 }) }),
    offer(2, "cheap-motors", {
      waitingDays: 7,
      charges: base(45_000),
      benefits: [
        {
          kind: "cash_discount",
          description: "Cash discount",
          value: rupees(20_000),
          conditions: null,
        },
        {
          kind: "exchange_bonus",
          description: "Exchange bonus",
          value: rupees(30_000),
          conditions: "When you trade in a car",
        },
      ],
    }),
    offer(3, "value-motors", {
      waitingDays: null,
      source: "buyer_report",
      collectedOn: "2026-10-01",
      charges: base(41_000),
      benefits: [
        {
          kind: "extended_warranty",
          description: "3-year extended warranty",
          value: rupees(40_000),
          conditions: null,
        },
      ],
    }),
    offer(4, "far-motors", {}),
  ];
  return { showrooms, offers };
}

const covers = (offer: ShowroomOffer, date: IsoDate) =>
  offer.validFrom <= date && (offer.validUntil === null || date < offer.validUntil);

/** As the database's window functions: over complete quotes only. */
function extremesWithin(
  found: NearbyOffer[],
  required: string[],
  differences: ChargeDifference[],
): Extremes {
  const amounts = found
    .filter(({ offer }) => required.every((code) => offer.charges.some((c) => c.code === code)))
    .map((entry) => {
      const sumOf = (moneyOff: boolean) =>
        entry.offer.benefits
          .filter((b) => b.conditions === null && MONEY_OFF_KINDS.includes(b.kind) === moneyOff)
          .reduce((sum, b) => sum + b.value, 0);
      const quoted = adjustFor(entry.offer, differences).charges.reduce(
        (sum, charge) => sum + charge.amount,
        0,
      );
      const payable = quoted - sumOf(true);
      return { entry, payable, value: payable - sumOf(false) };
    });
  if (amounts.length === 0) return NO_EXTREMES;
  const days = amounts.flatMap(({ entry }) => entry.offer.waitingDays ?? []);
  return {
    completeOffers: amounts.length,
    lowestPayable: paise(Math.min(...amounts.map((a) => a.payable))),
    highestPayable: paise(Math.max(...amounts.map((a) => a.payable))),
    lowestValuePrice: paise(Math.min(...amounts.map((a) => a.value))),
    nearestKm: Math.min(...amounts.map(({ entry }) => entry.distanceKm)),
    fewestWaitingDays: days.length > 0 ? Math.min(...days) : null,
  };
}

export class InMemoryShowroomRepository implements ShowroomRepository {
  readonly showrooms: Showroom[];
  readonly offers: ShowroomOffer[];
  /** Recorded but not approved: buyers don't see these. */
  readonly waiting = new Set<number>();
  private nextId = 100;

  constructor(
    data = sampleShowrooms(),
    private readonly pincodes: Record<string, GeoPoint> = { "500084": KONDAPUR },
  ) {
    this.showrooms = data.showrooms;
    this.offers = data.offers;
  }

  findPincodeLocation(pincode: string): Promise<Origin | null> {
    const point = this.pincodes[pincode];
    return Promise.resolve(point ? { ...point, stateCode: "TG" } : null);
  }

  findOffersNear(query: {
    variantId: string;
    origin: Origin;
    radiusKm: number;
    asOf: IsoDate;
    required: string[];
    limit: number;
    ownerType: OwnerType;
    quotesFor: OwnerType[];
    differences: ChargeDifference[];
  }): Promise<{ offers: NearbyOffer[]; total: number; extremes: Extremes }> {
    const found = this.showrooms
      .map((showroom) => ({ showroom, km: distanceKm(query.origin, showroom.location) }))
      .filter(({ km }) => km <= query.radiusKm)
      .flatMap(({ showroom, km }) => {
        const offers = this.offers.filter(
          (o) =>
            o.showroomId === showroom.id &&
            o.variantId === query.variantId &&
            !this.waiting.has(o.id) &&
            query.quotesFor.includes(o.ownerType) &&
            covers(o, query.asOf),
        );
        const offer =
          offers.find((o) => o.ownerType === query.ownerType) ??
          offers.find((o) => o.ownerType === "individual") ??
          offers[0];
        return offer
          ? [{ showroom, distanceKm: Math.round(km * 10) / 10, offer, history: [] }]
          : [];
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
    // The service re-ranks; tests here stay well under the limit.
    return Promise.resolve({
      offers: found.slice(0, query.limit),
      total: found.length,
      extremes: extremesWithin(found, query.required, query.differences),
    });
  }

  findNearby(query: {
    origin: Origin;
    radiusKm: number;
    asOf: IsoDate;
    limit: number;
  }): Promise<ShowroomNearby[]> {
    const near = this.showrooms
      .map((showroom) => ({
        showroom,
        distanceKm: distanceKm(query.origin, showroom.location),
        variantIds: this.offers
          .filter((o) => o.showroomId === showroom.id && covers(o, query.asOf))
          .map((o) => o.variantId),
      }))
      .filter((entry) => entry.distanceKm <= query.radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);
    return Promise.resolve(near.slice(0, query.limit));
  }

  findShowroom(showroomId: string): Promise<Showroom | null> {
    return Promise.resolve(this.showrooms.find((s) => s.id === showroomId) ?? null);
  }

  findCurrentOffers(showroomId: string, asOf: IsoDate): Promise<ShowroomOffer[]> {
    return Promise.resolve(
      this.offers.filter(
        (o) => o.showroomId === showroomId && !this.waiting.has(o.id) && covers(o, asOf),
      ),
    );
  }

  findOfferStatus(offerId: number, today: IsoDate): Promise<OfferStatus | null> {
    const offer = this.offers.find((o) => o.id === offerId && !this.waiting.has(o.id));
    const showroom = this.showrooms.find((s) => s.id === offer?.showroomId);
    if (!offer || !showroom) return Promise.resolve(null);
    const status = covers(offer, today) ? "available" : "expired";
    const { variantId } = offer;
    return Promise.resolve({ offerId, variantId, showroomName: showroom.name, status });
  }

  findContact(showroomId: string, variantId: string): Promise<ShowroomContact | null> {
    const showroom = this.showrooms.find((s) => s.id === showroomId);
    if (!showroom) return Promise.resolve(null);
    if (!variantId.startsWith("thar")) throw new VariantNotSoldHereError(showroomId, variantId);
    return Promise.resolve({
      showroomId,
      showroomName: showroom.name,
      variantName: "Mahindra Thar LX 4WD AT",
      phone: showroom.contact.phone,
      whatsapp: showroom.contact.whatsapp,
      email: showroom.contact.email,
    });
  }

  publishOffer(offer: NewShowroomOffer): Promise<PublishedOffer> {
    if (!this.showrooms.some((s) => s.id === offer.showroomId)) {
      return Promise.reject(new ShowroomNotFoundError(offer.showroomId));
    }
    const open = this.offers.find(
      (o) =>
        o.showroomId === offer.showroomId &&
        o.variantId === offer.variantId &&
        o.ownerType === offer.ownerType &&
        o.validUntil === null,
    );
    if (open && open.validFrom >= offer.effectiveFrom) {
      return Promise.reject(
        new OfferVersionConflictError(`The current offer starts on ${open.validFrom}.`),
      );
    }
    if (open) open.validUntil = offer.effectiveFrom;
    const id = this.nextId++;
    this.waiting.add(id);
    this.offers.push({
      id,
      showroomId: offer.showroomId,
      variantId: offer.variantId,
      ownerType: offer.ownerType,
      validFrom: offer.effectiveFrom,
      validUntil: null,
      waitingDays: offer.waitingDays,
      source: offer.source,
      collectedOn: offer.collectedOn,
      charges: offer.charges.map((c) => ({ ...c, amount: paise(c.amount) })),
      benefits: offer.benefits,
      insurance: offer.insurance,
    });
    return Promise.resolve({ id, supersededId: open?.id ?? null });
  }
}
