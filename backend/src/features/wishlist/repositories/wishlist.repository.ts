/** REPOSITORY (interface): shortlisted cars. Everything but the alerts is scoped to one user. */
import type {
  LowestOffer,
  ShortlistedPurchase,
  Watched,
  WishlistItem,
} from "../models/wishlist.model.js";

export interface WishlistRepository {
  /**
   * One row per car and pincode, however often it is sent. Sent again as it is, it keeps its lowest
   * price. Without one (`lowestPaise` null) it is still to be looked up, and an event that says so
   * is stored with it. Null: unknown car or pincode.
   */
  save(
    userId: string,
    item: ShortlistedPurchase & { priceAlerts: boolean },
  ): Promise<{ item: WishlistItem; version: number } | null>;
  /**
   * Newest first, after this position. A position is a time and an id, not only an id: a car taken
   * off and put back moves to the top, and must not take the reader there with it.
   */
  list(
    userId: string,
    after: string | null,
    limit: number,
  ): Promise<{ item: WishlistItem; position: string }[]>;
  find(userId: string, variantId: string, pincode: string): Promise<WishlistItem | null>;
  remove(userId: string, variantId: string, pincode: string): Promise<void>;
  /** Buyers who want alerts for this car, near this showroom. */
  findWatchers(variantId: string, showroomId: string): Promise<Watched[]>;
  /** The same item as it is now. Null: taken off, or for another purchase. */
  findWatched(watched: Watched): Promise<Watched | null>;
  /**
   * Remembers the lowest price found for the item at `watched.version` (null: no showroom has one),
   * and stores an alert if it is below the one before. In one step, so a repeated event finds nothing lower and alerts nobody
   * again. False: the item has changed since that version, so the price may be old; look again.
   */
  recordLowest(watched: Watched, lowest: LowestOffer | null): Promise<boolean>;
}
