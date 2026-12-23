/**
 * REPOSITORY (interface + Postgres): the admin's view of recorded quotes. Lists every
 * version, and fixes mistakes. A version is never edited or removed: a wrong one is marked
 * withdrawn with a reason, and a correction is a new version on the same dates.
 *
 * Every write locks the showroom's row first, exactly as publishing does (offer-store), so
 * publishes, corrections and withdrawals at one showroom happen one after another.
 */
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { AlreadyWithdrawnError, RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import { DomainError } from "../../../shared/errors/problem.js";
import { todayInIndia } from "../../../shared/utils/time.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type { NewShowroomOffer, ShowroomOffer } from "../models/showroom.model.js";
import {
  announceOffer,
  insertLines,
  OFFER_COLUMNS,
  publishOffer,
  totalOf,
  withLines,
  type OfferRow,
} from "./offer-store.js";

export type OfferRecord = ShowroomOffer & {
  showroomName: string;
  variantName: string;
  notes: string | null;
  createdAt: Date;
  withdrawnAt: Date | null;
  withdrawnReason: string | null;
};

export type OfferRecordFilter = { showroomId: string | null; variantId: string | null };

/** The right quote for a wrong version: showroom, car and dates stay as they were. */
export type OfferCorrection = Omit<NewShowroomOffer, "showroomId" | "variantId" | "effectiveFrom">;

export type ImportOutcome = { saved: boolean; problems: (string | null)[] };

export interface OfferRecordRepository {
  list(filter: OfferRecordFilter, after: number | null, limit: number): Promise<OfferRecord[]>;
  find(id: number): Promise<OfferRecord | null>;
  correct(
    id: number,
    correction: OfferCorrection,
    reason: string,
  ): Promise<{ id: number; correctedId: number }>;
  /**
   * Tries every quote in one transaction and says what was wrong with each (null = fine), in
   * the order given. Saves all of them, or none: none if `save` is false (a check) or any fails.
   */
  importAll(offers: NewShowroomOffer[], save: boolean): Promise<ImportOutcome>;
  /** Takes a version away; the one before it covers its dates again (`reopenedId`). */
  withdraw(id: number, reason: string, by: string): Promise<{ reopenedId: number | null }>;
}

type RecordRow = OfferRow & {
  showroom_name: string;
  variant_name: string;
  notes: string | null;
  created_at: Date;
  withdrawn_at: Date | null;
  withdrawn_reason: string | null;
};

const SQL_SELECT = `
  SELECT ${OFFER_COLUMNS}, s.name AS showroom_name,
         concat_ws(' ', b.name, m.name, v.name) AS variant_name,
         o.notes, o.created_at, o.withdrawn_at, o.withdrawn_reason
    FROM showroom_offers o
    JOIN showrooms s ON s.id = o.showroom_id
    JOIN variants v ON v.id = o.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id`;

const SQL_LIST = `${SQL_SELECT}
   WHERE ($1::text IS NULL OR o.showroom_id = $1)
     AND ($2::text IS NULL OR o.variant_id = $2)
     AND ($3::bigint IS NULL OR o.id < $3)
   ORDER BY o.id DESC
   LIMIT $4`;

const SQL_FIND = `${SQL_SELECT} WHERE o.id = $1`;

const SQL_LOCK_SHOWROOM = `
  SELECT 1 FROM showrooms
   WHERE id = (SELECT showroom_id FROM showroom_offers WHERE id = $1)
     FOR NO KEY UPDATE`;

// Read after the lock is held, so it sees what the previous holder committed.
const SQL_LOCK_VERSION = `
  SELECT showroom_id, variant_id, lower(valid_during) AS valid_from,
         withdrawn_at IS NOT NULL AS withdrawn
    FROM showroom_offers WHERE id = $1 FOR UPDATE`;

const SQL_WITHDRAW = `
  UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = $2 WHERE id = $1`;

const SQL_INSERT_CORRECTED = `
  INSERT INTO showroom_offers
    (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, notes, created_by)
  SELECT showroom_id, variant_id, valid_during, $2, $3::offer_source, $4::date, $5, $6
    FROM showroom_offers WHERE id = $1
  RETURNING id`;

// The live version that ended the day this one began takes its dates back.
const SQL_EXTEND_PREVIOUS = `
  UPDATE showroom_offers p
     SET valid_during = daterange(lower(p.valid_during), upper(w.valid_during))
    FROM showroom_offers w
   WHERE w.id = $1 AND p.showroom_id = w.showroom_id AND p.variant_id = w.variant_id
     AND p.withdrawn_at IS NULL AND upper(p.valid_during) = lower(w.valid_during)
  RETURNING p.id`;

type LockedVersion = {
  showroom_id: string;
  variant_id: string;
  valid_from: IsoDate;
  withdrawn: boolean;
};

export class PostgresOfferRecordRepository implements OfferRecordRepository {
  constructor(private readonly pool: Pool) {}

  async list(filter: OfferRecordFilter, after: number | null, limit: number) {
    const { rows } = await this.pool.query<RecordRow>(SQL_LIST, [
      filter.showroomId,
      filter.variantId,
      after,
      limit,
    ]);
    return this.toRecords(rows);
  }

  async find(id: number): Promise<OfferRecord | null> {
    const { rows } = await this.pool.query<RecordRow>(SQL_FIND, [id]);
    return (await this.toRecords(rows))[0] ?? null;
  }

  correct(id: number, correction: OfferCorrection, reason: string) {
    return withTransaction(this.pool, async (client) => {
      const wrong = await takeAway(client, id, reason);
      const { rows } = await client.query<{ id: number }>(SQL_INSERT_CORRECTED, [
        id,
        correction.waitingDays,
        correction.source,
        correction.collectedOn,
        correction.notes,
        correction.createdBy,
      ]);
      const newId = rows[0]?.id;
      if (newId === undefined) throw new Error("INSERT … RETURNING returned no row");
      await insertLines(client, newId, correction);
      // Buyers already know about a quote that has started. One that hasn't was going to be
      // announced on its day; that alert finds it withdrawn, so the right version gets its own.
      if (wrong.valid_from > todayInIndia(new Date())) {
        const { showroom_id: showroomId, variant_id: variantId } = wrong;
        await announceOffer(client, { offerId: newId, showroomId, variantId }, wrong.valid_from);
      }
      await recordActivity(client, {
        by: correction.createdBy,
        action: "quote.corrected",
        entity: "quote",
        entityId: newId,
        details: {
          showroomId: wrong.showroom_id,
          variantId: wrong.variant_id,
          replacesId: id,
          totalPaise: totalOf(correction),
          reason,
        },
      });
      return { id: newId, correctedId: id };
    });
  }

  importAll(offers: NewShowroomOffer[], save: boolean): Promise<ImportOutcome> {
    // Publishing locks the showroom. Taking them in one order means two imports at once wait
    // for each other instead of deadlocking.
    const inLockOrder = offers
      .map((offer, index) => ({ offer, index }))
      .sort((a, b) => a.offer.showroomId.localeCompare(b.offer.showroomId) || a.index - b.index);

    const tryAll = async (client: PoolClient): Promise<ImportOutcome> => {
      const problems: (string | null)[] = offers.map(() => null);
      for (const { offer, index } of inLockOrder) {
        problems[index] = await problemWith(client, offer);
      }
      return { saved: save && problems.every((problem) => problem === null), problems };
    };
    return withTransaction(this.pool, tryAll, (outcome) => outcome.saved);
  }

  withdraw(id: number, reason: string, by: string) {
    return withTransaction(this.pool, async (client) => {
      const wrong = await takeAway(client, id, reason);
      const { rows } = await client.query<{ id: number }>(SQL_EXTEND_PREVIOUS, [id]);
      const reopenedId = rows[0]?.id ?? null;
      await recordActivity(client, {
        by,
        action: "quote.withdrawn",
        entity: "quote",
        entityId: id,
        details: {
          showroomId: wrong.showroom_id,
          variantId: wrong.variant_id,
          reopenedId,
          reason,
        },
      });
      return { reopenedId };
    });
  }

  private async toRecords(rows: RecordRow[]): Promise<OfferRecord[]> {
    const offers = await withLines(this.pool, rows);
    return rows.map((row, index) => ({
      ...(offers[index] as ShowroomOffer),
      showroomName: row.showroom_name,
      variantName: row.variant_name,
      notes: row.notes,
      createdAt: row.created_at,
      withdrawnAt: row.withdrawn_at,
      withdrawnReason: row.withdrawn_reason,
    }));
  }
}

/** Publishes one quote of a batch; a refused one is undone on its own (savepoint). */
async function problemWith(client: PoolClient, offer: NewShowroomOffer): Promise<string | null> {
  await client.query("SAVEPOINT one_quote");
  try {
    await publishOffer(client, offer);
    await client.query("RELEASE SAVEPOINT one_quote");
    return null;
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    await client.query("ROLLBACK TO SAVEPOINT one_quote");
    return error.message;
  }
}

async function takeAway(client: PoolClient, id: number, reason: string): Promise<LockedVersion> {
  await client.query(SQL_LOCK_SHOWROOM, [id]);
  const { rows } = await client.query<LockedVersion>(SQL_LOCK_VERSION, [id]);
  const version = rows[0];
  if (!version) throw new RecordNotFoundError("quote", id);
  if (version.withdrawn) throw new AlreadyWithdrawnError("quote");
  await client.query(SQL_WITHDRAW, [id, reason]);
  return version;
}
