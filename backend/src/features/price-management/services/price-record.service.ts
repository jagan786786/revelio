/** SERVICE: the admin's list of prices, and fixing a wrong one. */
import { versionState, type VersionState } from "../../../shared/domain/admin-entry.js";
import { toPage, type Page } from "../../../shared/http/paging.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { assertUsualCorrection, importedPriceCheck, type Confirmation } from "./price-policy.js";
import type {
  PriceCorrection,
  PriceRecord,
  PriceRecordFilter,
  PriceRecordRepository,
} from "../repositories/price-record.repository.js";

export const PRICE_PAGE_SIZE = 30;

export type PriceRecordWithState = PriceRecord & { state: VersionState };

type ImportInput = {
  save: boolean;
  by: string;
  /** By row: what the admin said yes to (importedPriceCheck). */
  approvals: (string | null)[];
};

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

  correct(id: number, input: PriceCorrection & Confirmation) {
    const { confirmUnusual, reviewedWarning, ...correction } = input;
    return this.repository.correct(id, correction, (before, wrong) => {
      assertUsualCorrection(correction.amount, before, wrong, { confirmUnusual, reviewedWarning });
    });
  }

  /** Many prices from one file: all saved, or none (see importRows). */
  import(rows: unknown[], options: ImportInput) {
    const now = this.clock();
    const { approvals, ...rest } = options;
    return this.repository.importPrices(rows, {
      ...rest,
      checkFor: (price, index) =>
        importedPriceCheck(price, { now, index, approval: approvals[index] }),
    });
  }

  withdraw(id: number, reason: string, by: string) {
    return this.repository.withdraw(id, reason, by);
  }
}
