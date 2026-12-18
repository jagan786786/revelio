/**
 * REPOSITORY (interface): everything the showrooms feature reads from or writes to storage.
 */
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  GeoPoint,
  NearbyOffer,
  NewShowroomOffer,
  PublishedOffer,
  Showroom,
  ShowroomContact,
  ShowroomOffer,
} from "../models/showroom.model.js";

export interface ShowroomRepository {
  findPincodeLocation(pincode: string): Promise<GeoPoint | null>;
  /** Active showrooms within `radiusKm` with an offer for the car on `asOf`, nearest first. */
  findOffersNear(query: {
    variantId: string;
    origin: GeoPoint;
    radiusKm: number;
    asOf: IsoDate;
  }): Promise<NearbyOffer[]>;
  findShowroom(showroomId: string): Promise<Showroom | null>;
  /** Every offer valid on `asOf` at one showroom, for any car. */
  findCurrentOffers(showroomId: string, asOf: IsoDate): Promise<ShowroomOffer[]>;
  /** Null when the showroom isn't active; throws VariantNotSoldHereError for another brand. */
  findContact(showroomId: string, variantId: string): Promise<ShowroomContact | null>;
  publishOffer(offer: NewShowroomOffer): Promise<PublishedOffer>;
}
