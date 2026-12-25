/**
 * SERVICE: a buyer's saved quotes. The audit in a version is always made here, on the server, against
 * the fair price of the moment it is saved; what a browser worked out is never stored.
 */
import { RetryKeyReusedError } from "../../../shared/errors/idempotency.js";
import { toPage } from "../../../shared/http/paging.js";
import { contentHash } from "../../../shared/utils/content-hash.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import {
  DifferentCarError,
  DiscountTooLargeError,
  QuoteDateError,
  SavedQuoteNotFoundError,
  StaleQuoteError,
} from "../errors/saved-quote.errors.js";
import type {
  NewVersion,
  QuoteAuditor,
  QuoteInput,
  SavedQuote,
  SavedQuoteSummary,
} from "../models/saved-quote.model.js";
import type { SavedQuoteRepository } from "../repositories/saved-quote.repository.js";

export const PAGE_SIZE = 20;

export class SavedQuoteService {
  constructor(
    private readonly repository: SavedQuoteRepository,
    private readonly auditor: QuoteAuditor,
    private readonly clock: Clock = systemClock,
  ) {}

  /** The same key again returns the same quote, if it is for the same input. */
  async save(
    userId: string,
    key: string,
    name: string,
    input: QuoteInput,
  ): Promise<{ quote: SavedQuote; created: boolean }> {
    const first = await this.prepare(name, input);
    const saved = await this.repository.create(userId, key, name, first);
    if (saved.inputHash !== first.inputHash) throw new RetryKeyReusedError();
    return { quote: await this.get(userId, saved.id, 1), created: saved.created };
  }

  async revise(
    userId: string,
    quoteId: string,
    expectedVersion: number,
    name: string,
    input: QuoteInput,
  ): Promise<SavedQuote> {
    const next = await this.prepare(name, input);
    const added = await this.repository.addVersion(userId, quoteId, expectedVersion, name, next);
    switch (added.outcome) {
      case "added":
        return this.get(userId, quoteId, added.version);
      case "stale":
        throw new StaleQuoteError(added.currentVersion);
      case "different_car":
        throw new DifferentCarError();
      case "not_found":
        throw new SavedQuoteNotFoundError();
    }
  }

  async list(
    userId: string,
    after: string | null,
  ): Promise<{ quotes: SavedQuoteSummary[]; nextAfter: string | null }> {
    const page = toPage(await this.repository.list(userId, after, PAGE_SIZE + 1), PAGE_SIZE);
    return { quotes: page.items, nextAfter: page.nextAfter };
  }

  async get(userId: string, quoteId: string, version: number | null = null): Promise<SavedQuote> {
    const quote = await this.repository.find(userId, quoteId, version);
    if (!quote) throw new SavedQuoteNotFoundError();
    return quote;
  }

  async remove(userId: string, quoteId: string): Promise<void> {
    if (!(await this.repository.remove(userId, quoteId))) throw new SavedQuoteNotFoundError();
  }

  private async prepare(name: string, input: QuoteInput): Promise<NewVersion> {
    if (input.quotedOn > todayInIndia(this.clock())) throw new QuoteDateError();
    const payablePaise = payable(input);
    if (payablePaise < 0) throw new DiscountTooLargeError();
    const audit = await this.auditor.audit(input);
    return { input, inputHash: contentHash({ name, input }), payablePaise, audit };
  }
}

/** Every charge once, minus each discount the buyer gets, once. */
export function payable({ lines, discounts }: Pick<QuoteInput, "lines" | "discounts">): number {
  const total = lines.reduce((sum, line) => sum + line.amountPaise, 0);
  const off = discounts.reduce((sum, one) => sum + (one.applies ? one.amountPaise : 0), 0);
  return total - off;
}
