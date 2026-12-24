/**
 * REPOSITORY (interface): everything the showrooms feature reads from or writes to storage.
 */
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  Extremes,
  GeoPoint,
  NearbyOffer,
  NewShowroomOffer,
  OfferStatus,
  PublishedOffer,
  Ranking,
  Showroom,
  ShowroomContact,
  ShowroomOffer,
} from "../models/showroom.model.js";

export interface ShowroomRepository {
  findPincodeLocation(pincode: string): Promise<GeoPoint | null>;
  /**
   * Active showrooms within `radiusKm` with an offer for the car on `asOf`: the best `limit`
   * by the buyer's ranking (so a cut list never drops a better showroom), plus how many
   * matched and the extremes over all of those. Only quotes buyers may see (visible-offer).
   */
  findOffersNear(query: {
    variantId: string;
    origin: GeoPoint;
    radiusKm: number;
    asOf: IsoDate;
    ranking: Ranking;
    /** Charge codes a quote needs to be comparable; those that have them all come first. */
    required: string[];
    limit: number;
  }): Promise<{ offers: NearbyOffer[]; total: number; extremes: Extremes }>;
  findShowroom(showroomId: string): Promise<Showroom | null>;
  /** Every offer valid on `asOf` at one showroom, for any car. */
  findCurrentOffers(showroomId: string, asOf: IsoDate): Promise<ShowroomOffer[]>;
  /** Null when the showroom isn't active; throws VariantNotSoldHereError for another brand. */
  findContact(showroomId: string, variantId: string): Promise<ShowroomContact | null>;
  /** Null when it doesn't exist or buyers never saw it. */
  findOfferStatus(offerId: number, today: IsoDate): Promise<OfferStatus | null>;
  publishOffer(offer: NewShowroomOffer): Promise<PublishedOffer>;
}
