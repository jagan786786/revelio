/**
 * REPOSITORY (Postgres): observations. Each is read from its source again on the transaction that
 * stores it, under a lock for that source, so an event that is late, early or repeated can't put an
 * old state back. How one is stored: projection.ts.
 */
import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";
import {
  CITY_SQL,
  lockMarketSource,
  type MarketRecord,
  type MarketSource,
  type MarketSourceRef,
  type MarketSourceType,
} from "../../../shared/domain/market-source.js";
import type { Completeness } from "../engine/eligibility.js";
import { addMonths, firstDay, monthOf } from "../engine/months.js";
import { BASELINE_MONTHS, unusual, unusualIn } from "../engine/unusual.js";
import type { Counted, MonthKey } from "../models/market.model.js";
import { rebuildMonths, SQL_COUNTED } from "./aggregate.pg-repository.js";
import type { ObservationRepository, RecordOutcome } from "./market.repository.js";
import { linkShowroom, project, relocate } from "./projection.js";

export type MarketSources = Readonly<Record<MarketSourceType, MarketSource>>;

const SQL_RECEIPT = `
  INSERT INTO market_event_receipts (event_id, source_type, source_id) VALUES ($1, $2, $3)
  ON CONFLICT (event_id) DO NOTHING`;

// What has changed since it was worked in says nothing about what is usual.
const SQL_WINDOW = `${SQL_COUNTED} AND NOT o.is_stale
     AND o.city = $1 AND o.variant_id = $2
     AND o.observed_on >= $3::date AND o.observed_on < $4::date`;
const SQL_ONE = `${SQL_COUNTED} AND o.source_type = $1 AND o.source_id = $2 AND o.source_version = $3`;
// Behind their source, whatever became of the event that said so.
const SQL_STALE = `
  SELECT source_type AS "sourceType", source_id AS "sourceId" FROM market_observations
   WHERE is_current AND is_stale ORDER BY source_type, source_id`;
const SQL_FLAGGED = `
  SELECT source_id FROM market_reviews WHERE source_type = $1 AND source_id = ANY ($2::text[])`;
const SQL_FLAG = `
  INSERT INTO market_reviews
    (source_type, source_id, value_paise, baseline_paise, baseline_count, deviation_bps)
  VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (source_type, source_id) DO NOTHING`;

const SQL_MONTHS = `
  SELECT city, variant_id AS "variantId", to_char(observed_on, 'YYYY-MM') AS month
    FROM market_observations WHERE is_current
  UNION
  SELECT city, variant_id, to_char(month, 'YYYY-MM') FROM market_monthly
   ORDER BY 1, 2, 3`;
const SQL_TO_LINK = `
  SELECT DISTINCT o.showroom_id AS id FROM market_observations o
    JOIN dealer_branches b ON b.showroom_id = o.showroom_id AND b.status = 'approved'
    JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
   WHERE o.dealer_id IS NULL ORDER BY 1`;
const SQL_TO_RELOCATE = `
  SELECT DISTINCT o.rto_code AS id FROM market_observations o
    JOIN rtos r ON r.code = o.rto_code WHERE o.city <> ${CITY_SQL} ORDER BY 1`;

// One process a day. One that hasn't said for an hour that it is busy has died, and is taken over.
const SQL_START = `
  INSERT INTO market_reconciliations (started_at)
  SELECT now() WHERE NOT EXISTS (
    SELECT 1 FROM market_reconciliations
     WHERE finished_at > now() - interval '20 hours'
        OR (finished_at IS NULL AND seen_at > now() - interval '1 hour'))
  RETURNING id`;
const SQL_START_LOCK = `SELECT pg_advisory_xact_lock(hashtextextended('market-reconciliation', 0))`;
const SQL_BUSY = `UPDATE market_reconciliations SET seen_at = now() WHERE id = $1`;
const SQL_LEAVE = `
  UPDATE market_reconciliations SET seen_at = now() - interval '1 hour' WHERE id = $1`;
const SQL_FINISH = `
  UPDATE market_reconciliations SET finished_at = now(), missed = $2, drifted = $3 WHERE id = $1`;

export class PostgresObservationRepository implements ObservationRepository {
  constructor(
    private readonly pool: Pool,
    private readonly sources: MarketSources,
    private readonly unusualBps: number,
  ) {}

  read({ sourceType, sourceId }: MarketSourceRef): Promise<MarketRecord | null> {
    return this.sources[sourceType].read(this.pool, sourceId);
  }

  record(
    seen: MarketRecord,
    complete: Completeness,
    eventId: string | null,
  ): Promise<RecordOutcome> {
    const work = async (client: PoolClient): Promise<RecordOutcome> => {
      if (eventId !== null) {
        const receipt = [eventId, seen.sourceType, seen.sourceId];
        if ((await client.query(SQL_RECEIPT, receipt)).rowCount === 0) return "repeated";
      }
      const record = await this.lockAndRead(client, seen);
      if (record?.version !== seen.version) return "moved_on";
      if (!(await project(client, [{ record, complete }]))) return "unchanged";
      await this.flagIfUnusual(client, record);
      return "recorded";
    };
    // Refused as a value, so that the receipt goes too and the event is handled again.
    return withTransaction(this.pool, work, (outcome) => outcome !== "moved_on");
  }

  /**
   * On the transaction in which a buyer takes purchases back, or a reviewer turns one down: when it
   * commits, no figure has them any more, and its invoice is free for another. All locks before the first month, or two of these could wait for each other.
   */
  async forgetPurchases(client: PoolClient, reportIds: readonly string[]): Promise<void> {
    const records: MarketRecord[] = [];
    for (const sourceId of [...reportIds].sort()) {
      const record = await this.lockAndRead(client, { sourceType: "purchase_report", sourceId });
      if (record) records.push(record);
    }
    await project(
      client,
      records.map((record) => ({ record, complete: null })),
    );
  }

  linkShowroom(showroomId: string): Promise<number> {
    return withTransaction(this.pool, (client) => linkShowroom(client, showroomId));
  }

  relocate(rtoCode: string): Promise<number> {
    return withTransaction(this.pool, (client) => relocate(client, rtoCode));
  }

  async listRelabels(): Promise<{ showroomIds: string[]; rtoCodes: string[] }> {
    const idsOf = async (sql: string) =>
      (await this.pool.query<{ id: string }>(sql)).rows.map((row) => row.id);
    return { showroomIds: await idsOf(SQL_TO_LINK), rtoCodes: await idsOf(SQL_TO_RELOCATE) };
  }

  listSources(sourceType: MarketSourceType, after: string | null, limit: number) {
    return this.sources[sourceType].list(this.pool, after, limit);
  }

  async listStale(): Promise<MarketSourceRef[]> {
    return (await this.pool.query<MarketSourceRef>(SQL_STALE)).rows;
  }

  /** One read for the whole month; only what looks unusual is then looked at under its lock. */
  async flagUnusual(key: MonthKey): Promise<number> {
    const { rows } = await this.pool.query<Counted>(SQL_WINDOW, windowOf(key));
    let flagged = 0;
    for (const [sourceType, ones] of Map.groupBy(
      unusualIn(key.month, rows, this.unusualBps),
      (one) => one.sourceType,
    )) {
      const ids = ones.map((one) => one.sourceId);
      const known = await this.pool.query<{ source_id: string }>(SQL_FLAGGED, [sourceType, ids]);
      const done = new Set(known.rows.map((row) => row.source_id));
      for (const sourceId of ids.filter((id) => !done.has(id))) {
        if (await this.flagNow({ sourceType, sourceId })) flagged += 1;
      }
    }
    return flagged;
  }

  async listMonths(): Promise<MonthKey[]> {
    return (await this.pool.query<MonthKey>(SQL_MONTHS)).rows;
  }

  rebuild(month: MonthKey): Promise<boolean> {
    return withTransaction(this.pool, async (client) => (await rebuildMonths(client, [month])) > 0);
  }

  startReconciliation(): Promise<number | null> {
    return withTransaction(this.pool, async (client) => {
      await client.query(SQL_START_LOCK);
      return (await client.query<{ id: number }>(SQL_START)).rows[0]?.id ?? null;
    });
  }

  async stillReconciling(id: number): Promise<void> {
    await this.pool.query(SQL_BUSY, [id]);
  }

  async leaveReconciliation(id: number): Promise<void> {
    await this.pool.query(SQL_LEAVE, [id]);
  }

  async finishReconciliation(id: number, found: { missed: number; drifted: number }) {
    await this.pool.query(SQL_FINISH, [id, found.missed, found.drifted]);
  }

  private async lockAndRead(client: PoolClient, source: MarketSourceRef) {
    await lockMarketSource(source, client);
    return this.sources[source.sourceType].read(client, source.sourceId);
  }

  /** What the page read may be over by now: taken back, corrected, left out. */
  private flagNow(source: MarketSourceRef): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      const record = await this.lockAndRead(client, source);
      return record?.status === "approved" && this.flagIfUnusual(client, record);
    });
  }

  /** Under the source's lock, and only if this very version is what counts now. */
  private async flagIfUnusual(client: PoolClient, record: MarketRecord): Promise<boolean> {
    const { sourceType, sourceId, version } = record;
    const source = [sourceType, sourceId];
    const one = (await client.query<Counted>(SQL_ONE, [...source, version])).rows[0];
    if (!one) return false;
    const window = windowOf({ ...one, month: monthOf(one.observedOn) });
    const others = (await client.query<Counted>(SQL_WINDOW, window)).rows.filter(
      (other) =>
        other.sourceType === one.sourceType &&
        other.ownerType === one.ownerType &&
        other.paymentMode === one.paymentMode,
    );
    const flag = unusual(one, others, this.unusualBps);
    if (!flag) return false;
    const { value, baseline, baselineCount, deviationBps } = flag;
    const values = [...source, value, baseline, baselineCount, deviationBps];
    return (await client.query(SQL_FLAG, values)).rowCount === 1;
  }
}

/** The month and those before that still say what is usual. */
const windowOf = ({ city, variantId, month }: MonthKey) => [
  ...[city, variantId],
  ...[firstDay(addMonths(month, -BASELINE_MONTHS)), firstDay(addMonths(month, 1))],
];
