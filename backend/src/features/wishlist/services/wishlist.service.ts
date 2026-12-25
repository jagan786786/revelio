/**
 * SERVICE: a buyer's shortlist, and alerts when a car on it gets cheaper. "Cheaper" compares like
 * with like: the lowest complete quote for the same car, place, buyer and payment.
 */
import { UnknownCarOrPlaceError } from "../errors/wishlist.errors.js";
import type {
  LowestOffer,
  LowestOfferSource,
  ShortlistedPurchase,
  WishlistItem,
} from "../models/wishlist.model.js";
import type { WishlistRepository } from "../repositories/wishlist.repository.js";

export const LIST_LIMIT = 100;

export class WishlistService {
  constructor(
    private readonly repository: WishlistRepository,
    private readonly offers: LowestOfferSource,
    /** Something was stored for the outbox. */
    private readonly deliver: () => void = () => undefined,
  ) {}

  /** Puts it on the list, or changes it there. */
  async save(
    userId: string,
    item: ShortlistedPurchase & { priceAlerts: boolean },
  ): Promise<WishlistItem> {
    // From here on a price below this one is news.
    const lowest = await this.offers.find(item);
    const saved = await this.repository.save(userId, item, lowest?.payablePaise ?? null);
    if (!saved) throw new UnknownCarOrPlaceError();
    return saved;
  }

  list(userId: string): Promise<WishlistItem[]> {
    return this.repository.list(userId, LIST_LIMIT);
  }

  remove(userId: string, variantId: string, pincode: string): Promise<void> {
    return this.repository.remove(userId, variantId, pincode);
  }

  /** Event: buyers can see a new showroom quote. Safe to repeat. */
  async offerPublished(event: { variantId: string; showroomId: string }): Promise<void> {
    const watchers = await this.repository.findWatchers(event.variantId, event.showroomId);
    // Many buyers ask the same question: one comparison for each different one.
    const answers = new Map<string, LowestOffer | null>();
    for (const watcher of watchers) {
      const question = [watcher.pincode, watcher.ownerType, watcher.paymentMode].join();
      if (!answers.has(question)) answers.set(question, await this.offers.find(watcher));
      const lowest = answers.get(question);
      if (lowest) await this.repository.recordLowest(watcher, lowest);
    }
    if (watchers.length > 0) this.deliver();
  }
}
