import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { assertRulesCover } from "../../../shared/database/rule-coverage.js";
import type { RuleProblemFinder } from "../../../shared/domain/pricing.js";
import { importRows, type ImportReport } from "../../../shared/database/import-rows.js";
import { AlreadyWithdrawnError, RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import { paise } from "../../../shared/utils/money.js";
import type {
  IsoDate,
  PublishedExShowroomPrice,
  NewExShowroomPrice,
  PriceCheck,
} from "../models/price.model.js";
import { priceRow } from "../dto/price.request.js";
import type {
  PriceRecord,
  PriceRecordRepository,
  PriceImportOptions,
  PriceRecordFilter,
  PriceCorrection,
  CorrectionCheck,
} from "./price-record.repository.js";
import {
  PriceVersionConflictError,
  StateNotServedError,
  VariantNotFoundError,
} from "../errors/price.errors.js";

/** Postgres error codes this repository translates into domain errors. */
const PG_FOREIGN_KEY_VIOLATION = "23503";
const PG_EXCLUSION_VIOLATION = "23P01";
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
  SELECT id, amount_paise AS amount, lower(valid_during) AS valid_from FROM ex_showroom_prices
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
  constructor(
    private readonly pool: Pool,
    /** Says which buyers of a car our tax rules couldn't price (the pricing engine). */
    private readonly findRuleProblems: RuleProblemFinder,
  ) {}

  publishExShowroomPrice(
    price: NewExShowroomPrice,
    check: PriceCheck,
  ): Promise<PublishedExShowroomPrice> {
    return withTransaction(this.pool, (client) => this.publishPrice(client, price, check));
  }
  importPrices(rows: unknown[], { save, by, checkFor }: PriceImportOptions): Promise<ImportReport> {
    // Versions this file adds get a new id on every try, so they are named by their row.
    const fromThisFile = new Map<string, string>();
    return importRows(this.pool, rows, {
      schema: priceRow,
      save,
      write: async (client, { amountPaise, ...row }, index) => {
        const price = { ...row, amount: paise(amountPaise), createdBy: by };
        const check = checkFor(price, index);
        const published = await this.publishPrice(client, price, (before) => {
          const version = before && (fromThisFile.get(before.version) ?? before.version);
          check(before && { ...before, version: version ?? before.version });
        });
        fromThisFile.set(String(published.id), `row ${String(index)}`);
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
      const before = await client.query<{ id: number; amount: number; valid_from: IsoDate }>(
        SQL_BEFORE,
        [wrong.variant_id, wrong.state_code, wrong.valid_from],
      );
      check(
        before.rows[0]
          ? {
              amount: paise(before.rows[0].amount),
              validFrom: before.rows[0].valid_from,
              version: String(before.rows[0].id),
            }
          : null,
        { amount: paise(wrong.amount_paise), validFrom: wrong.valid_from, version: String(id) },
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
      const { variant_id: variantId, state_code: stateCode, valid_from: asOf } = wrong;
      await assertRulesCover(client, this.findRuleProblems, { variantId, stateCode, asOf });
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

  /** Publishes on the caller's transaction, so an import can save many prices or none. */
  private async publishPrice(
    client: PoolClient,
    price: NewExShowroomPrice,
    check: PriceCheck,
  ): Promise<PublishedExShowroomPrice> {
    try {
      const published = await replaceOpenPrice(client, price, check);
      await assertRulesCover(client, this.findRuleProblems, {
        variantId: price.variantId,
        stateCode: price.stateCode,
        asOf: price.effectiveFrom,
      });
      return published;
    } catch (error) {
      throw translateConstraintError(error, price.stateCode);
    }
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
async function replaceOpenPrice(
  client: PoolClient,
  price: NewExShowroomPrice,
  check: PriceCheck,
): Promise<PublishedExShowroomPrice> {
  // Serialise publishers of the same car, across every process sharing this database.
  // Locking only the open price row is not enough: a second publisher waiting on it wakes
  // after the first commits, finds that row is no longer open (its WHERE is re-checked),
  // sees no open row at all, and collides with the first one's new row. Locking the
  // variant row first makes the second publisher start only after the first has
  // committed, so it reads the new open price and is accepted or refused on the dates.
  // NO KEY UPDATE conflicts with itself but not with the KEY SHARE lock that foreign keys
  // take, so ordinary inserts referencing this variant are not blocked.
  const variant = await client.query("SELECT 1 FROM variants WHERE id = $1 FOR NO KEY UPDATE", [
    price.variantId,
  ]);
  if (variant.rowCount === 0) throw new VariantNotFoundError(price.variantId);

  // Lock the open version too: it is the row this transaction changes.
  const open = await client.query<{ id: number; amount: number; valid_from: IsoDate }>(
    `SELECT id, amount_paise AS amount, lower(valid_during) AS valid_from
           FROM ex_showroom_prices
          WHERE variant_id = $1 AND state_code = $2 AND upper_inf(valid_during)
            AND withdrawn_at IS NULL
            FOR UPDATE`,
    [price.variantId, price.stateCode],
  );
  const current = open.rows[0];
  if (current && current.valid_from >= price.effectiveFrom) {
    throw new PriceVersionConflictError(
      `The current price already starts on ${current.valid_from}. ` +
        "A new price must start after it.",
    );
  }
  check(
    current
      ? {
          amount: paise(current.amount),
          validFrom: current.valid_from,
          version: String(current.id),
        }
      : null,
  );
  if (current) {
    await client.query(
      `UPDATE ex_showroom_prices
              SET valid_during = daterange(lower(valid_during), $2::date)
            WHERE id = $1`,
      [current.id, price.effectiveFrom],
    );
  }

  const inserted = await client.query<{ id: number }>(
    `INSERT INTO ex_showroom_prices
           (variant_id, state_code, amount_paise, valid_during, source, source_url, created_by)
         VALUES ($1, $2, $3, daterange($4::date, NULL), $5, $6, $7)
         RETURNING id`,
    [
      price.variantId,
      price.stateCode,
      price.amount,
      price.effectiveFrom,
      price.source,
      price.sourceUrl,
      price.createdBy,
    ],
  );
  const id = inserted.rows[0]?.id;
  if (id === undefined) throw new Error("INSERT … RETURNING returned no row");
  await recordActivity(client, {
    by: price.createdBy,
    action: "price.published",
    entity: "price",
    entityId: id,
    details: {
      variantId: price.variantId,
      stateCode: price.stateCode,
      amountPaise: price.amount,
      validFrom: price.effectiveFrom,
    },
  });

  return {
    id,
    variantId: price.variantId,
    stateCode: price.stateCode,
    amount: price.amount,
    validFrom: price.effectiveFrom,
    supersededId: current?.id ?? null,
  };
}

/** Turns constraint violations that reflect a user mistake or a race into domain errors. */
function translateConstraintError(error: unknown, stateCode: string): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === PG_FOREIGN_KEY_VIOLATION) return new StateNotServedError(stateCode);
  if (code === PG_EXCLUSION_VIOLATION) {
    // Another publish for the same car and state won the race.
    return new PriceVersionConflictError("Another price was published at the same time. Retry.");
  }
  return error;
}
