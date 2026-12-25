/**
 * SERVICE: a buyer's shortlist, and alerts when a car on it gets cheaper. "Cheaper" compares like
 * with like: the lowest complete quote for the same car, place, buyer and payment.
 */
import { UnknownCarOrPlaceError } from "../errors/wishlist.errors.js";
import type {
  LowestOffer,
  LowestOfferSource,
  ShortlistedPurchase,
  Watched,
  WishlistItem,
} from "../models/wishlist.model.js";
import type { WishlistRepository } from "../repositories/wishlist.repository.js";

export const PAGE_SIZE = 25;
/** Far more than two workers and the buyer can change one item between a look and a write. */
const MOST_LOOKS = 10;

export class WishlistService {
  constructor(
    private readonly repository: WishlistRepository,
    private readonly offers: LowestOfferSource,
    /** Something was stored for the outbox. */
    private readonly deliver: () => void = () => undefined,
    private readonly onLookUpError: (error: unknown) => void = () => undefined,
  ) {}

  /** Puts it on the list, or changes it there. */
  async save(
    userId: string,
    item: ShortlistedPurchase & { priceAlerts: boolean },
  ): Promise<WishlistItem> {
    const saved = await this.repository.save(userId, item);
    if (!saved) throw new UnknownCarOrPlaceError();
    if (saved.item.lowestPaise !== null) return saved.item;
    // From here on a price below this one is news. Looked up after saving: a quote published in
    // between then finds the item, or is found by it.
    const { variantId, pincode, ownerType, paymentMode } = item;
    try {
      const { version } = saved;
      await this.lookUp({ userId, variantId, pincode, ownerType, paymentMode, version });
      return (await this.repository.find(userId, variantId, pincode)) ?? saved.item;
    } catch (error) {
      // It is on the list, so the answer is yes. The stored event looks its price up again.
      this.onLookUpError(error);
      this.deliver();
      return saved.item;
    }
  }

  /** Event: a car was saved without a price. Nothing to do if one was looked up since. */
  async priceWanted(saved: Watched): Promise<void> {
    const current = await this.repository.findWatched(saved);
    if (current?.version === saved.version) await this.lookUp(current);
  }

  async list(
    userId: string,
    after: string | null,
  ): Promise<{ items: WishlistItem[]; nextAfter: string | null }> {
    const found = await this.repository.list(userId, after, PAGE_SIZE + 1);
    const page = found.slice(0, PAGE_SIZE);
    return {
      items: page.map(({ item }) => item),
      nextAfter: found.length > PAGE_SIZE ? (page.at(-1)?.position ?? null) : null,
    };
  }

  find(userId: string, variantId: string, pincode: string): Promise<WishlistItem | null> {
    return this.repository.find(userId, variantId, pincode);
  }

  remove(userId: string, variantId: string, pincode: string): Promise<void> {
    return this.repository.remove(userId, variantId, pincode);
  }

  /** Event: buyers can see a new showroom quote. Safe to repeat, and to run in any order. */
  async offerPublished(event: { variantId: string; showroomId: string }): Promise<void> {
    const watchers = await this.repository.findWatchers(event.variantId, event.showroomId);
    // Many buyers ask the same question: one comparison for each different one.
    const answers = new Map<string, LowestOffer | null>();
    for (const watcher of watchers) {
      const question = [watcher.pincode, watcher.ownerType, watcher.paymentMode].join();
      let lowest = answers.get(question);
      if (lowest === undefined) {
        lowest = await this.offers.find(watcher);
        answers.set(question, lowest);
      }
      if (await this.repository.recordLowest(watcher, lowest)) continue;
      const current = await this.repository.findWatched(watcher);
      if (current) await this.lookUp(current);
    }
    if (watchers.length > 0) this.deliver();
  }

  /**
   * Looks the lowest price up and remembers it, unless the item changed while we looked: then what
   * we found may be older than what is there, so look again. (Not under a lock: a comparison is
   * slow, and needs a second connection.)
   */
  private async lookUp(item: Watched): Promise<void> {
    let current: Watched | null = item;
    for (let look = 0; look < MOST_LOOKS && current; look += 1) {
      const lowest = await this.offers.find(current);
      if (await this.repository.recordLowest(current, lowest)) return;
      current = await this.repository.findWatched(current);
    }
    if (current) throw new Error("a shortlisted car kept changing"); // the outbox tries again
  }
}
