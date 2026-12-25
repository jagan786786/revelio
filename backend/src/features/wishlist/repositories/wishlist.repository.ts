/** REPOSITORY (interface): shortlisted cars. Everything but the alerts is scoped to one user. */
import type { OffersChanged } from "../../../shared/domain/offers-changed.js";
import type { MomentCursor } from "../../../shared/validation/fields.js";
import type { Look } from "../engine/price-news.js";
import type {
  PriceMemory,
  ShortlistedPurchase,
  Watched,
  WishlistItem,
} from "../models/wishlist.model.js";

export interface WishlistRepository {
  /**
   * One row per car and pincode, however often it is sent. Sent again as it is, it keeps what we
   * know of its price. If that is nothing (`lowestPaise` null), an event is stored with it that says
   * so. Null: unknown car or pincode.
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
    after: MomentCursor | null,
    limit: number,
  ): Promise<{ item: WishlistItem; position: MomentCursor }[]>;
  find(userId: string, variantId: string, pincode: string): Promise<WishlistItem | null>;
  remove(userId: string, variantId: string, pincode: string): Promise<void>;

  /**
   * Cars with alerts on that this change may touch: this car (or any of the showroom's), near the
   * showroom. In a fixed order, a page at a time, after the item with this id.
   */
  findWatchers(change: OffersChanged, after: string | null, limit: number): Promise<Watched[]>;
  /** Cars nobody has looked at today (India), in the same order. */
  findUnchecked(after: string | null, limit: number): Promise<Watched[]>;
  /** The same item as it is now. Null: taken off, or for another purchase. */
  findWatched(watched: Watched): Promise<Watched | null>;
  /**
   * Remembers what `look` makes of the offers found for the item at `watched.version`, and stores an
   * alert if there is news and the buyer wants it: in one step. False: the item has changed since that
   * version, so the offers may be old; look again.
   */
  settle(watched: Watched, look: (memory: PriceMemory) => Look): Promise<boolean>;
  /** Stores that this item's price must be looked up again. */
  wantPrice(watched: Watched): Promise<void>;
  /** Stores that the watchers after this item are still to be looked at. */
  leaveRest(change: OffersChanged, after: string): Promise<void>;
}
