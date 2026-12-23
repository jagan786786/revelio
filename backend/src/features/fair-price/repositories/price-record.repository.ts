/**
 * REPOSITORY (interface + Postgres): the admin's view of published prices. Lists every
 * version, and fixes mistakes. A version is never edited or removed: a wrong one is marked
 * withdrawn with a reason, and a correction is a new version on the same dates.
 *
 * Every write locks the car's row first, exactly as publishing does (fair-price.pg-repository),
 * so publishes, corrections and withdrawals of one car happen one after another.
 */
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { importRows, type ImportReport } from "../../../shared/database/import-rows.js";
import { AlreadyWithdrawnError, RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import { paise, type Paise } from "../../../shared/utils/money.js";
import type {
  IsoDate,
  NewExShowroomPrice,
  PriceBefore,
  PriceCheck,
} from "../models/fair-price.model.js";
import { priceRow } from "../dto/fair-price.request.js";
import { publishPrice } from "./fair-price.pg-repository.js";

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

export interface PriceRecordRepository {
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

type Row = Omit<PriceRecord, "amount"> & { amount: number };

const SQL_SELECT = `
  SELECT p.id, p.variant_id AS "variantId", concat_ws(' ', b.name, m.name, v.name) AS "variantName",
         p.state_code AS "stateCode", p.amount_paise AS amount,
         lower(p.valid_during) AS "validFrom", upper(p.valid_during) AS "validUntil",
         p.source, p.source_url AS "sourceUrl", p.created_at AS "createdAt",
         p.withdrawn_at AS "withdrawnAt", p.withdrawn_reason AS "withdrawnReason"
    FROM ex_showroom_prices p
    JOIN variants v ON v.id = p.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id`;

const SQL_LIST = `${SQL_SELECT}
   WHERE ($1::text IS NULL OR p.variant_id = $1)
     AND ($2::text IS NULL OR p.state_code = $2)
     AND ($3::bigint IS NULL OR p.id < $3)
   ORDER BY p.id DESC
   LIMIT $4`;

const SQL_FIND = `${SQL_SELECT} WHERE p.id = $1`;

// The live version that ends the day this one begins. Read with the car locked.
const SQL_BEFORE = `
  SELECT amount_paise AS amount, lower(valid_during) AS valid_from FROM ex_showroom_prices
   WHERE variant_id = $1 AND state_code = $2 AND withdrawn_at IS NULL
     AND upper(valid_during) = $3::date`;

const SQL_LOCK_VARIANT = `
  SELECT 1 FROM variants
   WHERE id = (SELECT variant_id FROM ex_showroom_prices WHERE id = $1)
     FOR NO KEY UPDATE`;

// Read after the lock is held, so it sees what the previous holder committed.
const SQL_LOCK_VERSION = `
  SELECT variant_id, state_code, amount_paise, lower(valid_during) AS valid_from,
         upper(valid_during) AS valid_until, withdrawn_at IS NOT NULL AS withdrawn
    FROM ex_showroom_prices WHERE id = $1 FOR UPDATE`;

const SQL_WITHDRAW = `
  UPDATE ex_showroom_prices SET withdrawn_at = now(), withdrawn_reason = $2 WHERE id = $1`;

const SQL_INSERT_CORRECTED = `
  INSERT INTO ex_showroom_prices
    (variant_id, state_code, amount_paise, valid_during, source, source_url, created_by)
  SELECT variant_id, state_code, $2, valid_during, $3, $4, $5 FROM ex_showroom_prices WHERE id = $1
  RETURNING id`;

// The live version that ended the day this one began takes its dates back.
const SQL_EXTEND_PREVIOUS = `
  UPDATE ex_showroom_prices p
     SET valid_during = daterange(lower(p.valid_during), upper(w.valid_during))
    FROM ex_showroom_prices w
   WHERE w.id = $1 AND p.variant_id = w.variant_id AND p.state_code = w.state_code
     AND p.withdrawn_at IS NULL AND upper(p.valid_during) = lower(w.valid_during)
  RETURNING p.id`;

type LockedVersion = {
  variant_id: string;
  state_code: string;
  amount_paise: number;
  valid_from: IsoDate;
  valid_until: IsoDate | null;
  withdrawn: boolean;
};

export class PostgresPriceRecordRepository implements PriceRecordRepository {
  constructor(private readonly pool: Pool) {}

  importPrices(rows: unknown[], { save, by, checkFor }: PriceImportOptions): Promise<ImportReport> {
    return importRows(this.pool, rows, {
      schema: priceRow,
      save,
      write: async (client, { amountPaise, ...row }, index) => {
        const price = { ...row, amount: paise(amountPaise), createdBy: by };
        await publishPrice(client, price, checkFor(price, index));
      },
    });
  }

  async list(
    filter: PriceRecordFilter,
    after: number | null,
    limit: number,
  ): Promise<PriceRecord[]> {
    const { rows } = await this.pool.query<Row>(SQL_LIST, [
      filter.variantId,
      filter.stateCode,
      after,
      limit,
    ]);
    return rows.map(toRecord);
  }

  async find(id: number): Promise<PriceRecord | null> {
    const { rows } = await this.pool.query<Row>(SQL_FIND, [id]);
    return rows[0] ? toRecord(rows[0]) : null;
  }

  correct(id: number, correction: PriceCorrection, check: CorrectionCheck) {
    return withTransaction(this.pool, async (client) => {
      const wrong = await this.takeAway(client, id, correction.reason);
      const before = await client.query<{ amount: number; valid_from: IsoDate }>(SQL_BEFORE, [
        wrong.variant_id,
        wrong.state_code,
        wrong.valid_from,
      ]);
      check(
        before.rows[0]
          ? { amount: paise(before.rows[0].amount), validFrom: before.rows[0].valid_from }
          : null,
        { amount: paise(wrong.amount_paise), validFrom: wrong.valid_from },
      );
      const { rows } = await client.query<{ id: number }>(SQL_INSERT_CORRECTED, [
        id,
        correction.amount,
        correction.source,
        correction.sourceUrl,
        correction.by,
      ]);
      const newId = rows[0]?.id;
      if (newId === undefined) throw new Error("INSERT … RETURNING returned no row");
      await recordActivity(client, {
        by: correction.by,
        action: "price.corrected",
        entity: "price",
        entityId: newId,
        details: {
          variantId: wrong.variant_id,
          stateCode: wrong.state_code,
          replacesId: id,
          fromPaise: wrong.amount_paise,
          toPaise: correction.amount,
          reason: correction.reason,
        },
      });
      return { id: newId, correctedId: id };
    });
  }

  withdraw(id: number, reason: string, by: string) {
    return withTransaction(this.pool, async (client) => {
      const wrong = await this.takeAway(client, id, reason);
      const { rows } = await client.query<{ id: number }>(SQL_EXTEND_PREVIOUS, [id]);
      const reopenedId = rows[0]?.id ?? null;
      await recordActivity(client, {
        by,
        action: "price.withdrawn",
        entity: "price",
        entityId: id,
        details: {
          variantId: wrong.variant_id,
          stateCode: wrong.state_code,
          amountPaise: wrong.amount_paise,
          reopenedId,
          reason,
        },
      });
      return { reopenedId };
    });
  }

  private async takeAway(client: PoolClient, id: number, reason: string): Promise<LockedVersion> {
    await client.query(SQL_LOCK_VARIANT, [id]);
    const { rows } = await client.query<LockedVersion>(SQL_LOCK_VERSION, [id]);
    const version = rows[0];
    if (!version) throw new RecordNotFoundError("price", id);
    if (version.withdrawn) throw new AlreadyWithdrawnError("price");
    await client.query(SQL_WITHDRAW, [id, reason]);
    return version;
  }
}

function toRecord(row: Row): PriceRecord {
  return { ...row, amount: paise(row.amount) };
}
