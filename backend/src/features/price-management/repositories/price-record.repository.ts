/**
 * REPOSITORY (interface): the admin's view of published prices. Lists every
 * version, and fixes mistakes. A version is never edited or removed: a wrong one is marked
 * withdrawn with a reason, and a correction is a new version on the same dates.
 *
 * Every write locks the car's row first, exactly as publishing does (price-record.pg-repository),
 * so publishes, corrections and withdrawals of one car happen one after another.
 */

import type { ImportReport } from "../../../shared/database/import-rows.js";
import type { Paise } from "../../../shared/utils/money.js";
import type {
  IsoDate,
  NewExShowroomPrice,
  PublishedExShowroomPrice,
  PriceBefore,
  PriceCheck,
} from "../models/price.model.js";

export type PriceRecord = {
  id: number;
  variantId: string;
  variantName: string;
  stateCode: string;
  amount: Paise;
  validFrom: IsoDate;
  /** First day it no longer applies; null = open-ended. */
  validUntil: IsoDate | null;
  source: string;
  sourceUrl: string | null;
  createdAt: Date;
  withdrawnAt: Date | null;
  withdrawnReason: string | null;
};

export type PriceRecordFilter = { variantId: string | null; stateCode: string | null };

export type PriceCorrection = {
  amount: Paise;
  source: string;
  sourceUrl: string | null;
  reason: string;
  by: string;
};

export type PriceImportOptions = {
  save: boolean;
  by: string;
  /** `index`: the row's place in the file, from 0. */
  checkFor: (price: NewExShowroomPrice, index: number) => PriceCheck;
};

/** As PriceCheck, also given the version being replaced. */
export type CorrectionCheck = (before: PriceBefore, wrong: NonNullable<PriceBefore>) => void;

export interface PricePublisher {
  /**
   * Starts a new price version on `effectiveFrom` and ends the open one the day before,
   * atomically. Throws PriceVersionConflictError if the open version starts on or after
   * `effectiveFrom`, and VariantNotFoundError if the variant doesn't exist. `check` may refuse.
   */
  publishExShowroomPrice(
    price: NewExShowroomPrice,
    check: PriceCheck,
  ): Promise<PublishedExShowroomPrice>;
}

export interface PriceRecordRepository extends PricePublisher {
  list(filter: PriceRecordFilter, after: number | null, limit: number): Promise<PriceRecord[]>;
  find(id: number): Promise<PriceRecord | null>;
  /** Replaces a wrong version with a right one on the same dates. Returns the new id. */
  correct(
    id: number,
    correction: PriceCorrection,
    check: CorrectionCheck,
  ): Promise<{ id: number; correctedId: number }>;
  importPrices(rows: unknown[], options: PriceImportOptions): Promise<ImportReport>;
  /** Takes a version away; the one before it covers its dates again (`reopenedId`). */
  withdraw(id: number, reason: string, by: string): Promise<{ reopenedId: number | null }>;
}
