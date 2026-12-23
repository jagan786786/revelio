/** SERVICE: the admin's list of prices, and fixing a wrong one. */
import { versionState, type VersionState } from "../../../shared/domain/admin-entry.js";
import { toPage, type Page } from "../../../shared/http/paging.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { assertUsualCorrection, priceCheck } from "./price-policy.js";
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

  correct(
    id: number,
    { confirmUnusual, ...correction }: PriceCorrection & { confirmUnusual: boolean },
  ) {
    return this.repository.correct(id, correction, (before, wrong) => {
      if (!confirmUnusual) assertUsualCorrection(correction.amount, before, wrong);
    });
  }

  /** Many prices from one file: all saved, or none (see importRows). */
  import(rows: unknown[], options: { save: boolean; confirmUnusual: boolean; by: string }) {
    const now = this.clock();
    const { confirmUnusual, ...rest } = options;
    return this.repository.importPrices(rows, {
      ...rest,
      checkFor: (price) => priceCheck(price, { now, confirmUnusual }),
    });
  }

  withdraw(id: number, reason: string, by: string) {
    return this.repository.withdraw(id, reason, by);
  }
}
