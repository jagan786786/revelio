/**
 * SERVICE: a buyer's shortlist, and alerts when a car on it gets cheaper. "Cheaper" compares like
 * with like: complete quotes for the same car, place, buyer and payment (engine/price-news.ts).
 *
 * Prices are looked up again when a showroom's offers change, and once a day for the changes that
 * have no event: quotes that end or get too old, new taxes.
 */
import type { OffersChanged } from "../../../shared/domain/offers-changed.js";
import { forEachLimited } from "../../../shared/utils/concurrency.js";
import { toMomentCursor, type MomentCursor } from "../../../shared/validation/fields.js";
import { look } from "../engine/price-news.js";
import { UnknownCarOrPlaceError } from "../errors/wishlist.errors.js";
import type {
  Offered,
  OfferSource,
  ShortlistedPurchase,
  Watched,
  WishlistItem,
} from "../models/wishlist.model.js";
import type { WishlistRepository } from "../repositories/wishlist.repository.js";

export const PAGE_SIZE = 25;
/** Far more than two workers and the buyer can change one item between a look and a write. */
const MOST_LOOKS = 10;
/** One event's share of the work; the rest is another event, so others get their turn between. */
const WATCHERS_AT_A_TIME = 200;
/** Each holds one connection at a time: leaves most of the pool to requests. */
const LOOKS_AT_ONCE = 4;

export class WishlistService {
  constructor(
    private readonly repository: WishlistRepository,
    private readonly offers: OfferSource,
    /** Something was stored for the outbox. */
    private readonly deliver: () => void = () => undefined,
    private readonly onLookUpError: (error: unknown) => void = () => undefined,
    private readonly watchersAtATime = WATCHERS_AT_A_TIME,
  ) {}

  /** Puts it on the list, or changes it there. */
  async save(
    userId: string,
    purchase: ShortlistedPurchase & { priceAlerts: boolean },
  ): Promise<WishlistItem> {
    const saved = await this.repository.save(userId, purchase);
    if (!saved) throw new UnknownCarOrPlaceError();
    const { item, version } = saved;
    if (item.lowestPaise !== null) return item;
    // From here on a price below this one is news. Looked up after saving: a quote published in
    // between then finds the item, or is found by it.
    const { variantId, pincode, ownerType, paymentMode } = purchase;
    try {
      await this.lookUp({
        ...{ id: item.id, userId, variantId, pincode, ownerType, paymentMode, version },
      });
      return (await this.repository.find(userId, variantId, pincode)) ?? item;
    } catch (error) {
      // It is on the list, so the answer is yes. The stored event looks its price up again.
      this.onLookUpError(error);
      this.deliver();
      return item;
    }
  }

  async list(
    userId: string,
    after: MomentCursor | null,
  ): Promise<{ items: WishlistItem[]; nextAfter: string | null }> {
    const found = await this.repository.list(userId, after, PAGE_SIZE + 1);
    const page = found.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    return {
      items: page.map(({ item }) => item),
      nextAfter: found.length > PAGE_SIZE && last ? toMomentCursor(last.position) : null,
    };
  }

  find(userId: string, variantId: string, pincode: string): Promise<WishlistItem | null> {
    return this.repository.find(userId, variantId, pincode);
  }

  remove(userId: string, variantId: string, pincode: string): Promise<void> {
    return this.repository.remove(userId, variantId, pincode);
  }

  /** Event: one car's price is to be looked up. Nothing to do if it was since. */
  async priceWanted(wanted: Watched): Promise<void> {
    const current = await this.repository.findWatched(wanted);
    if (current?.version !== wanted.version) return;
    await this.lookUp(current);
    this.deliver();
  }

  /**
   * Event: buyers can see a new quote, or no longer see one. Safe to repeat, and to run in any
   * order. `after`: the watchers from this item on, as the ones before are done.
   */
  async offersChanged({
    after = null,
    ...change
  }: OffersChanged & { after?: string | null }): Promise<void> {
    const limit = this.watchersAtATime;
    const watchers = await this.repository.findWatchers(change, after, limit);
    await this.lookUpAll(watchers);
    const last = watchers.at(-1);
    if (last && watchers.length === limit) await this.repository.leaveRest(change, last.id);
    if (last) this.deliver();
  }

  /** Every day: the cars that nobody has looked at yet today. Returns how many there were.
   * `stop`: leaves the rest, after a page of them, to the next time. */
  async lookAtUnchecked(stop?: AbortSignal): Promise<number> {
    let count = 0;
    let after: string | null = null;
    for (;;) {
      const items: Watched[] = await this.repository.findUnchecked(after, this.watchersAtATime);
      await this.lookUpAll(items);
      count += items.length;
      after = items.at(-1)?.id ?? null;
      if (items.length < this.watchersAtATime || stop?.aborted) break;
    }
    if (count > 0) this.deliver();
    return count;
  }

  /** One that fails doesn't hold up the others: it gets an event of its own, with its own retries. */
  private async lookUpAll(items: Watched[]): Promise<void> {
    // Many buyers ask the same question: one comparison for each different one.
    const answers = new Map<string, Promise<Offered[]>>();
    const answerTo = (item: Watched) => {
      const question = [item.variantId, item.pincode, item.ownerType, item.paymentMode].join();
      const answer = answers.get(question) ?? this.offers.find(item);
      answers.set(question, answer);
      return answer;
    };
    await forEachLimited(items, LOOKS_AT_ONCE, async (item) => {
      try {
        await this.lookUp(item, answerTo(item));
      } catch (error) {
        this.onLookUpError(error);
        await this.repository.wantPrice(item);
      }
    });
  }

  /**
   * Looks at the offers and remembers them, unless the item changed while we looked: then what we
   * found may be older than what is there, so look again. (Not under a lock: a comparison is slow,
   * and needs a second connection.) `answer`: offers asked for after the item was read.
   */
  private async lookUp(item: Watched, answer?: Promise<Offered[]>): Promise<void> {
    let current: Watched | null = item;
    let asked = answer;
    for (let n = 0; n < MOST_LOOKS && current; n += 1) {
      const offers: Offered[] = await (asked ?? this.offers.find(current));
      asked = undefined;
      if (await this.repository.settle(current, (memory) => look(memory, offers))) return;
      current = await this.repository.findWatched(current);
    }
    if (current) throw new Error("a shortlisted car kept changing"); // its event tries again
  }
}
