/** REPOSITORY (interface): shortlisted cars. Everything but the alerts is scoped to one user. */
import type {
  LowestOffer,
  ShortlistedPurchase,
  Watcher,
  WishlistItem,
} from "../models/wishlist.model.js";

export interface WishlistRepository {
  /** One row per car and pincode, however often it is sent. Null: unknown car or pincode. */
  save(
    userId: string,
    item: ShortlistedPurchase & { priceAlerts: boolean },
    lowestPaise: number | null,
  ): Promise<WishlistItem | null>;
  list(userId: string, limit: number): Promise<WishlistItem[]>;
  remove(userId: string, variantId: string, pincode: string): Promise<void>;
  /** Buyers who want alerts for this car, near this showroom. */
  findWatchers(variantId: string, showroomId: string): Promise<Watcher[]>;
  /**
   * Remembers the lowest price now, and stores an alert if it is below the one before. In one step,
   * so a repeated event finds nothing lower and alerts nobody again.
   */
  recordLowest(watcher: Watcher, lowest: LowestOffer): Promise<void>;
}
