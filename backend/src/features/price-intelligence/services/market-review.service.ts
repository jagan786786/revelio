/** SERVICE: a person looks at prices far from the others, and says whether they count. */
import { toPage } from "../../../shared/http/paging.js";
import {
  MarketReviewMovedError,
  MarketReviewNotFoundError,
  OwnEntryError,
} from "../errors/market.errors.js";
import type { MarketReview, ReviewDecision, ReviewStatus } from "../models/market.model.js";
import type { MarketReviewRepository } from "../repositories/market.repository.js";

export const PAGE_SIZE = 25;

export class MarketReviewService {
  constructor(
    private readonly reviews: MarketReviewRepository,
    /** Something was stored for the outbox. */
    private readonly deliver: () => void = () => undefined,
  ) {}

  async list(
    status: ReviewStatus | null,
    after: string | null,
  ): Promise<{ reviews: MarketReview[]; nextAfter: string | null }> {
    const page = toPage(await this.reviews.list(status, after, PAGE_SIZE + 1), PAGE_SIZE);
    return { reviews: page.items, nextAfter: page.nextAfter };
  }

  async decide(decision: ReviewDecision): Promise<void> {
    const outcome = await this.reviews.decide(decision);
    if (outcome === "not_found") throw new MarketReviewNotFoundError();
    if (outcome === "moved") throw new MarketReviewMovedError();
    if (outcome === "own_entry") throw new OwnEntryError();
    this.deliver();
  }
}
