/** SERVICE: the admin's list of prices, and fixing a wrong one. */
import {
  assertStartsSoonEnough,
  isUnusual,
  RecordNotFoundError,
  UnusualAmountError,
  versionState,
  type VersionState,
} from "../../../shared/domain/admin-entry.js";
import { toPage, type Page } from "../../../shared/http/paging.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  PriceCorrection,
  PriceRecord,
  PriceRecordFilter,
  PriceRecordRepository,
} from "../repositories/price-record.repository.js";

export const PRICE_PAGE_SIZE = 30;

export type PriceRecordWithState = PriceRecord & { state: VersionState };

export class PriceRecordService {
  constructor(
    private readonly repository: PriceRecordRepository,
    private readonly clock: Clock = systemClock,
  ) {}

  async list(filter: PriceRecordFilter, after: number | null): Promise<Page<PriceRecordWithState>> {
    const today = todayInIndia(this.clock());
    const page = toPage(
      await this.repository.list(filter, after, PRICE_PAGE_SIZE + 1),
      PRICE_PAGE_SIZE,
    );
    return {
      ...page,
      items: page.items.map((record) => ({ ...record, state: versionState(record, today) })),
    };
  }

  /**
   * The corrected amount is compared with the version BEFORE the wrong one: the wrong amount
   * itself says nothing about what is normal. A car's first price has nothing before it, so
   * there the wrong one is all we have, and a second look costs one click.
   */
  async correct(id: number, correction: PriceCorrection & { confirmUnusual: boolean }) {
    const wrong = await this.repository.find(id);
    if (!wrong) throw new RecordNotFoundError("price", id);
    if (!correction.confirmUnusual) {
      const history = await this.repository.list(
        { variantId: wrong.variantId, stateCode: wrong.stateCode },
        null,
        PRICE_PAGE_SIZE,
      );
      const before = history.find(
        (version) => version.withdrawnAt === null && version.validUntil === wrong.validFrom,
      );
      const expected = before ?? wrong;
      if (isUnusual(correction.amount, expected.amount)) {
        throw unusualPrice(correction.amount, expected.amount);
      }
    }
    return this.repository.correct(id, correction);
  }

  /** Many prices from one file: all saved, or none (see importRows). */
  import(rows: unknown[], options: { save: boolean; confirmUnusual: boolean; by: string }) {
    const now = this.clock();
    return this.repository.importPrices(rows, {
      ...options,
      check: (price, last) => {
        assertStartsSoonEnough(price.effectiveFrom, now);
        if (!options.confirmUnusual) assertUsualPrice(price, last, todayInIndia(now));
      },
    });
  }

  withdraw(id: number, reason: string, by: string) {
    return this.repository.withdraw(id, reason, by);
  }
}

const inRupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/** A car's first price outside this is a typo more often than a car (₹3 lakh to ₹1 crore). */
const USUAL_FIRST_PRICE = { from: 3_00_000_00, to: 1_00_00_000_00 };

/** What looks wrong about a new price, compared with the one it follows. */
export function assertUsualPrice(
  price: { amount: number; effectiveFrom: IsoDate },
  last: { amount: number; validFrom: IsoDate } | null,
  today: IsoDate,
): void {
  if (last && isUnusual(price.amount, last.amount)) throw unusualPrice(price.amount, last.amount);
  const { from, to } = USUAL_FIRST_PRICE;
  if (!last && (price.amount < from || price.amount > to)) throw firstPrice(price.amount);
  // One that starts no later than the current price is refused anyway: nothing to confirm.
  if (last?.validFrom === price.effectiveFrom) return;
  if (price.effectiveFrom < today) {
    throw new UnusualAmountError(
      `${price.effectiveFrom} is in the past, so prices since then change too. Check the date.`,
    );
  }
}

export function firstPrice(amount: number): UnusualAmountError {
  return new UnusualAmountError(
    `${inRupees.format(amount / 100)} is this car's first price here, so there is nothing to ` +
      "compare it with. Check the digits.",
  );
}

export function unusualPrice(amount: number, expected: number): UnusualAmountError {
  return new UnusualAmountError(
    `${inRupees.format(amount / 100)} is far from the last price, ${inRupees.format(expected / 100)}. ` +
      "Check the digits.",
  );
}
