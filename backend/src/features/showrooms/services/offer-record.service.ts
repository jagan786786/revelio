/** SERVICE: the admin's list of quotes, and fixing a wrong one. */
import {
  RecordNotFoundError,
  UnusualAmountError,
  versionState,
  type VersionState,
} from "../../../shared/domain/admin-entry.js";
import { DomainError } from "../../../shared/errors/problem.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import { toPage, type Page } from "../../../shared/http/paging.js";
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import type {
  OfferCorrection,
  OfferRecord,
  OfferRecordFilter,
  OfferRecordRepository,
} from "../repositories/offer-record.repository.js";
import type { NewShowroomOffer } from "../models/showroom.model.js";
import { lastDayShown, offerVisibility, type OfferVisibility } from "../engine/offer-visibility.js";
import type { OfferEntryCheck } from "./offer-entry-check.js";

export const OFFER_PAGE_SIZE = 20;

/** "old": time to collect a new one. "hidden": buyers no longer see it. */
export type QuoteAge = "fresh" | "old" | "hidden";
export type OfferRecordWithState = OfferRecord & {
  state: VersionState;
  age: QuoteAge;
  /** Whether buyers see it, or why not. */
  visibility: OfferVisibility;
  /** The last day buyers see it, once approved. */
  shownUntil: IsoDate;
};

/** A row of an import: the quote, or why the row couldn't be read. */
export type ImportRow = { offer: NewShowroomOffer } | { problem: string };
export type ImportReport = {
  saved: boolean;
  rows: {
    ok: boolean;
    problem: string | null;
    /** Looks wrong, but can be confirmed. */ unusual: boolean;
  }[];
};

export class OfferRecordService {
  constructor(
    private readonly repository: OfferRecordRepository,
    private readonly entryCheck: Pick<OfferEntryCheck, "assertPlausible">,
    private readonly quoteAge: { oldAfterDays: number; hiddenAfterDays: number },
    private readonly clock: Clock = systemClock,
  ) {}

  async list(filter: OfferRecordFilter, after: number | null): Promise<Page<OfferRecordWithState>> {
    const today = todayInIndia(this.clock());
    const page = toPage(
      await this.repository.list(filter, after, OFFER_PAGE_SIZE + 1),
      OFFER_PAGE_SIZE,
    );
    return {
      ...page,
      items: page.items.map((record) => ({
        ...record,
        state: versionState(record, today),
        age: this.ageOf(record.collectedOn, today),
        visibility: offerVisibility(record, today, this.quoteAge.hiddenAfterDays),
        shownUntil: lastDayShown(record, this.quoteAge.hiddenAfterDays),
      })),
    };
  }

  async correct(
    id: number,
    correction: OfferCorrection,
    { reason, confirmUnusual }: { reason: string; confirmUnusual: boolean },
  ) {
    const wrong = await this.repository.find(id);
    if (!wrong) throw new RecordNotFoundError("quote", id);
    await this.entryCheck.assertPlausible(
      {
        ...correction,
        showroomId: wrong.showroomId,
        variantId: wrong.variantId,
        ownerType: wrong.ownerType,
        effectiveFrom: wrong.validFrom,
      },
      confirmUnusual,
    );
    return this.repository.correct(id, correction, reason);
  }

  /**
   * Checks every row, then saves all of them or none. `save: false` only checks, running the
   * very same steps, so what it reports is what saving would do.
   */
  async import(
    rows: ImportRow[],
    { save, confirmUnusual }: { save: boolean; confirmUnusual: boolean },
  ): Promise<ImportReport> {
    const report: ImportReport["rows"] = [];
    for (const row of rows) {
      if ("problem" in row) {
        report.push({ ok: false, problem: row.problem, unusual: false });
        continue;
      }
      try {
        await this.entryCheck.assertPlausible(row.offer, confirmUnusual);
        report.push({ ok: true, problem: null, unusual: false });
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        const unusual = error instanceof UnusualAmountError;
        report.push({ ok: false, problem: error.message, unusual });
      }
    }

    const readable = rows.flatMap((row, index) => ("offer" in row ? [{ index, ...row }] : []));
    const allPlausible = report.every((row) => row.ok);
    const { saved, problems } = await this.repository.importAll(
      readable.map((row) => row.offer),
      save && allPlausible,
    );
    problems.forEach((problem, position) => {
      const row = report[readable[position]?.index ?? -1];
      if (row?.ok && problem !== null) Object.assign(row, { ok: false, problem });
    });
    return { saved, rows: report };
  }

  private ageOf(collectedOn: IsoDate, today: IsoDate): QuoteAge {
    const days = (Date.parse(today) - Date.parse(collectedOn)) / 86_400_000;
    if (days > this.quoteAge.hiddenAfterDays) return "hidden";
    return days > this.quoteAge.oldAfterDays ? "old" : "fresh";
  }

  withdraw(id: number, reason: string, by: string) {
    return this.repository.withdraw(id, reason, by);
  }
}
