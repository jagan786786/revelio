/** REPOSITORY (interface): shortlisted cars. Everything but the alerts is scoped to one user. */
import type {
  LowestOffer,
  ShortlistedPurchase,
  Watched,
  WishlistItem,
} from "../models/wishlist.model.js";

export interface WishlistRepository {
  /**
   * One row per car and pincode, however often it is sent; its lowest price is still to be looked
   * up. Null: unknown car or pincode.
   */
  save(
    userId: string,
    item: ShortlistedPurchase & { priceAlerts: boolean },
  ): Promise<{ version: number } | null>;
  /** Newest first, after the item with this id. */
  list(userId: string, after: string | null, limit: number): Promise<WishlistItem[]>;
  find(userId: string, variantId: string, pincode: string): Promise<WishlistItem | null>;
  remove(userId: string, variantId: string, pincode: string): Promise<void>;
  /** Buyers who want alerts for this car, near this showroom. */
  findWatchers(variantId: string, showroomId: string): Promise<Watched[]>;
  /** The same item as it is now. Null: taken off, or for another purchase. */
  findWatched(watched: Watched): Promise<Watched | null>;
  /**
   * Remembers the lowest price found for the item at `watched.version`, and stores an alert if it
   * is below the one before. In one step, so a repeated event finds nothing lower and alerts nobody
   * again. False: the item has changed since that version, so the price may be old; look again.
   */
  recordLowest(watched: Watched, lowest: LowestOffer): Promise<boolean>;
}
