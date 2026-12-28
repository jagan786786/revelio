/**
 * REPOSITORY (interface): everything the showrooms feature reads from or writes to storage.
 */
import type { OwnerType } from "../../../shared/domain/purchase.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  ChargeDifference,
  Extremes,
  Origin,
  NearbyOffer,
  NewShowroomOffer,
  OfferStatus,
  PublishedOffer,
  Ranking,
  Showroom,
  ShowroomContact,
  ShowroomNearby,
  ShowroomOffer,
} from "../models/showroom.model.js";

export interface ShowroomRepository {
  findPincodeLocation(pincode: string): Promise<Origin | null>;
  /**
   * Active showrooms within `radiusKm`, in the buyer's own state, with an offer for the car on `asOf`: the best `limit`
   * by the buyer's ranking (so a cut list never drops a better showroom), plus how many
   * matched and the extremes over all of those. Only quotes buyers may see (visible-offer).
   */
  findOffersNear(query: {
    variantId: string;
    origin: Origin;
    radiusKm: number;
    asOf: IsoDate;
    ranking: Ranking;
    /** Charge codes a quote needs to be comparable; those that have them all come first. */
    required: string[];
    limit: number;
    /** Who is buying: a showroom's quote for them comes before its others (quote-for-buyer). */
    ownerType: OwnerType;
    /** Only quotes made for these kinds of buyer: the others can't be adjusted. */
    quotesFor: OwnerType[];
    /** What the buyer pays differently, counted into every amount this returns. */
    differences: ChargeDifference[];
  }): Promise<{ offers: NearbyOffer[]; total: number; extremes: Extremes }>;
  /** Every open showroom within `radiusKm`, in the buyer's own state, the nearest first. */
  findNearby(query: {
    origin: Origin;
    radiusKm: number;
    asOf: IsoDate;
    limit: number;
  }): Promise<ShowroomNearby[]>;
  findShowroom(showroomId: string): Promise<Showroom | null>;
  /** Every offer valid on `asOf` at one showroom, for any car. */
  findCurrentOffers(showroomId: string, asOf: IsoDate): Promise<ShowroomOffer[]>;
  /** Null when the showroom isn't active; throws VariantNotSoldHereError for another brand. */
  findContact(showroomId: string, variantId: string): Promise<ShowroomContact | null>;
  /** Null when it doesn't exist or buyers never saw it. */
  findOfferStatus(offerId: number, today: IsoDate): Promise<OfferStatus | null>;
  publishOffer(offer: NewShowroomOffer): Promise<PublishedOffer>;
}
