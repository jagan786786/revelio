/**
 * REPOSITORY (Postgres): observations. Each is read from its source again on the transaction that
 * stores it, under a lock for that source, so an event that is late, early or repeated can't put an
 * old state back.
 */
import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";
import type {
  MarketRecord,
  MarketSource,
  MarketSourceRef,
  MarketSourceType,
} from "../../../shared/domain/market-source.js";
import { observe, type Completeness } from "../engine/eligibility.js";
import { addMonths, firstDay, monthOf } from "../engine/months.js";
import { BASELINE_MONTHS, unusual } from "../engine/unusual.js";
import type { Counted, MonthKey, Observation } from "../models/market.model.js";
import { rebuildMonths, SQL_COUNTED } from "./aggregate.pg-repository.js";
import type { ObservationRepository, RecordOutcome } from "./market.repository.js";

export type MarketSources = Readonly<Record<MarketSourceType, MarketSource>>;

const SQL_RECEIPT = `
  INSERT INTO market_event_receipts (event_id, source_type, source_id) VALUES ($1, $2, $3)
  ON CONFLICT (event_id) DO NOTHING`;
const SQL_ONE_AT_A_TIME = `
  SELECT pg_advisory_xact_lock(hashtextextended('market-source:' || $1 || ':' || $2, 0))`;
const SQL_EXCLUDED = `
  SELECT 1 FROM market_reviews
   WHERE source_type = $1 AND source_id = $2 AND status = 'excluded'`;
const SQL_WHERE_NOW = `
  SELECT city, variant_id AS "variantId", to_char(observed_on, 'YYYY-MM') AS month
    FROM market_observations WHERE source_type = $1 AND source_id = $2 AND is_current`;
const SQL_RETIRE = `
  UPDATE market_observations SET is_current = false
   WHERE source_type = $1 AND source_id = $2 AND is_current AND source_version <> $3`;

const DETAILS = [
  ...["quality", "city", "showroom_id", "variant_id", "owner_type", "payment_mode", "observed_on"],
  ...["payable_paise", "cash_discount_paise", "benefits", "waiting_days", "delivery_days"],
  ...["insurance_paise", "insurance_package", "quoted_paise", "quote_match"],
];
const of = (row: string) => DETAILS.map((column) => `${row}.${column}`).join(", ");
const SQL_STORE = `
  INSERT INTO market_observations AS o (source_type, source_id, source_version, ${DETAILS.join(", ")})
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
  ON CONFLICT (source_type, source_id, source_version) DO UPDATE
     SET is_current = true, recorded_at = now(),
         (${DETAILS.join(", ")}) = ROW(${of("EXCLUDED")})
   WHERE NOT o.is_current OR (${of("o")}) IS DISTINCT FROM (${of("EXCLUDED")})`;
// A buyer took it back: the amounts of its earlier versions go as well.
const SQL_BLANK = `
  UPDATE market_observations
     SET payable_paise = NULL, cash_discount_paise = NULL, benefits = '[]', waiting_days = NULL,
         delivery_days = NULL, insurance_paise = NULL, insurance_package = NULL,
         quoted_paise = NULL, quote_match = NULL, quality = 'withdrawn'
   WHERE source_type = $1 AND source_id = $2 AND NOT is_current AND payable_paise IS NOT NULL`;

const SQL_OTHERS = `${SQL_COUNTED}
     AND o.source_type = $1 AND o.source_id <> $2 AND o.city = $3 AND o.variant_id = $4
     AND o.owner_type = $5 AND o.payment_mode = $6
     AND o.observed_on >= $7::date AND o.observed_on < $8::date`;
// Named by its kind and id together, so that one text is the whole cursor.
const SQL_NOT_FLAGGED = `${SQL_COUNTED}
     AND ($1::text IS NULL OR o.source_type || ':' || o.source_id > $1)
     AND NOT EXISTS (SELECT 1 FROM market_reviews r
                      WHERE r.source_type = o.source_type AND r.source_id = o.source_id)
   ORDER BY o.source_type || ':' || o.source_id LIMIT $2`;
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

// One process a day; one that died is taken over after an hour.
const SQL_START = `
  INSERT INTO market_reconciliations (started_at)
  SELECT now() WHERE NOT EXISTS (
    SELECT 1 FROM market_reconciliations
     WHERE finished_at > now() - interval '20 hours'
        OR (finished_at IS NULL AND started_at > now() - interval '1 hour'))
  RETURNING id`;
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
    const source = [seen.sourceType, seen.sourceId];
    const work = async (client: PoolClient): Promise<RecordOutcome> => {
      if (eventId !== null) {
        const { rowCount } = await client.query(SQL_RECEIPT, [eventId, ...source]);
        if (rowCount === 0) return "repeated";
      }
      await client.query(SQL_ONE_AT_A_TIME, source);
      const record = await this.sources[seen.sourceType].read(client, seen.sourceId);
      if (record?.version !== seen.version) return "moved_on";
      const excluded = ((await client.query(SQL_EXCLUDED, source)).rowCount ?? 0) > 0;
      const observation = observe(record, complete, excluded);

      const before = (await client.query<MonthKey>(SQL_WHERE_NOW, source)).rows;
      await client.query(SQL_RETIRE, [...source, record.version]);
      const { rowCount } = await client.query(SQL_STORE, valuesOf(observation));
      if (rowCount === 0) return "unchanged";
      if (observation.payablePaise === null) await client.query(SQL_BLANK, source);

      const { city, variantId, observedOn } = observation;
      await rebuildMonths(client, [...before, { city, variantId, month: monthOf(observedOn) }]);
      if (observation.quality === "eligible") await this.flagIfUnusual(client, observation);
      return "recorded";
    };
    // Refused as a value, so that the receipt goes too and the event is handled again.
    return withTransaction(this.pool, work, (outcome) => outcome !== "moved_on");
  }

  listSources(sourceType: MarketSourceType, after: string | null, limit: number) {
    return this.sources[sourceType].list(this.pool, after, limit);
  }

  async flagUnusual(after: string | null, limit: number): Promise<string | null> {
    const { rows } = await this.pool.query<Counted>(SQL_NOT_FLAGGED, [after, limit]);
    for (const one of rows) await this.flagIfUnusual(this.pool, one);
    const last = rows.at(-1);
    return last && rows.length === limit ? `${last.sourceType}:${last.sourceId}` : null;
  }

  async listMonths(): Promise<MonthKey[]> {
    return (await this.pool.query<MonthKey>(SQL_MONTHS)).rows;
  }

  rebuild(month: MonthKey): Promise<boolean> {
    return withTransaction(this.pool, async (client) => (await rebuildMonths(client, [month])) > 0);
  }

  startReconciliation(): Promise<number | null> {
    return withTransaction(this.pool, async (client) => {
      await client.query(SQL_ONE_AT_A_TIME, ["reconciliation", ""]);
      return (await client.query<{ id: number }>(SQL_START)).rows[0]?.id ?? null;
    });
  }

  async finishReconciliation(id: number, found: { missed: number; drifted: number }) {
    await this.pool.query(SQL_FINISH, [id, found.missed, found.drifted]);
  }

  private async flagIfUnusual(
    client: Pool | PoolClient,
    one: Observation | Counted,
  ): Promise<void> {
    if (one.payablePaise === null) return;
    const month = monthOf(one.observedOn);
    const { rows } = await client.query<Counted>(SQL_OTHERS, [
      ...[one.sourceType, one.sourceId, one.city, one.variantId, one.ownerType, one.paymentMode],
      ...[firstDay(addMonths(month, -BASELINE_MONTHS)), firstDay(addMonths(month, 1))],
    ]);
    const flag = unusual(one.payablePaise, rows, this.unusualBps);
    if (!flag) return;
    await client.query(SQL_FLAG, [
      ...[one.sourceType, one.sourceId, flag.value, flag.baseline],
      ...[flag.baselineCount, flag.deviationBps],
    ]);
  }
}

const valuesOf = (one: Observation) => [
  ...[one.sourceType, one.sourceId, one.version, one.quality, one.city, one.showroomId],
  ...[one.variantId, one.ownerType, one.paymentMode, one.observedOn, one.payablePaise],
  ...[one.cashDiscountPaise, JSON.stringify(one.benefits), one.waitingDays, one.deliveryDays],
  ...[one.insurancePaise, one.insurancePackage, one.quotedPaise, one.quoteMatch],
];
