/**
 * REPOSITORY (Postgres): the monthly figures. A month is always worked out again as a whole, on one
 * transaction, from the observations that count in it now. So the same event twice, or two events in
 * the wrong order, end in the same figures.
 *
 * Two changes to one month take turns (an advisory lock for that car, city and month). The second
 * reads after the first has committed, so neither is lost.
 */
import type { Pool, PoolClient } from "pg";
import { CITY_SQL } from "../../../shared/domain/market-source.js";
import { figuresOf } from "../engine/aggregate.js";
import { addMonths, firstDay } from "../engine/months.js";
import {
  BY_PURCHASE,
  POLICY_VERSION,
  type Counted,
  type Figure,
  type MonthKey,
  type StoredFigure,
  type TrendQuery,
} from "../models/market.model.js";

const SQL_ONE_AT_A_TIME = `
  SELECT pg_advisory_xact_lock(hashtextextended('market:' || $1 || '|' || $2 || '|' || $3, 0))`;

const OWNER_NOW = `
  SELECT b.dealer_id FROM dealer_branches b
    JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
   WHERE b.showroom_id = o.showroom_id AND b.status = 'approved'`;
/**
 * `o` still has to be worked in: its source changed, its showroom has a dealer now, or its RTO is part
 * of another city. Read from the tables that were changed, so it is true from that commit on, whether
 * or not any event is delivered.
 */
export const SQL_BEHIND = `(
  o.is_stale OR (o.dealer_id IS NULL AND EXISTS (${OWNER_NOW}))
  OR EXISTS (SELECT 1 FROM rtos r WHERE r.code = o.rto_code AND ${CITY_SQL} <> o.city))`;

/** What counts, each with whose showroom it is: `WHERE` is added by the caller. */
export const SQL_COUNTED = `
  SELECT o.source_type AS "sourceType", o.source_id AS "sourceId", o.city,
         o.showroom_id AS "showroomId", o.variant_id AS "variantId", o.owner_type AS "ownerType",
         o.payment_mode AS "paymentMode", o.observed_on AS "observedOn",
         o.payable_paise AS "payablePaise", o.cash_discount_paise AS "cashDiscountPaise",
         o.waiting_days AS "waitingDays", o.delivery_days AS "deliveryDays",
         o.insurance_paise AS "insurancePaise", o.insurance_package AS "insurancePackage",
         coalesce(o.dealer_id::text, (${OWNER_NOW})::text, 'showroom:' || o.showroom_id) AS dealer
    FROM market_observations o
   WHERE o.is_current AND o.quality = 'eligible'`;
const SQL_MONTH = `${SQL_COUNTED}
     AND o.city = $1 AND o.variant_id = $2 AND o.observed_on >= $3::date AND o.observed_on < $4::date`;

const COLUMNS = `
  metric, owner_type AS "ownerType", payment_mode AS "paymentMode", median_value AS median,
  sample_size AS "sampleSize", dealer_count AS "dealerCount"`;
const SQL_STORED = `
  SELECT ${COLUMNS}, policy_version AS policy FROM market_monthly
   WHERE city = $1 AND variant_id = $2 AND month = $3::date`;
const SQL_SAVE = `
  INSERT INTO market_monthly
    (metric, city, variant_id, owner_type, payment_mode, month, median_value, sample_size,
     dealer_count, policy_version)
  SELECT f.metric, $1, $2, f."ownerType", f."paymentMode", $3::date, f.median, f."sampleSize",
         f."dealerCount", $5
    FROM jsonb_to_recordset($4::jsonb)
      AS f (metric text, "ownerType" text, "paymentMode" text, median bigint, "sampleSize" int,
            "dealerCount" int)
  ON CONFLICT (metric, city, variant_id, owner_type, payment_mode, month) DO UPDATE
     SET median_value = EXCLUDED.median_value, sample_size = EXCLUDED.sample_size,
         dealer_count = EXCLUDED.dealer_count, policy_version = EXCLUDED.policy_version,
         refreshed_at = now()`;

// A month that rests on anything that isn't worked in is left out: there may be too few dealers now.
const SQL_TREND = `
  SELECT ${COLUMNS}, to_char(month, 'YYYY-MM') AS month, refreshed_at AS "refreshedAt"
    FROM market_monthly m
   WHERE metric = $1 AND city = $2 AND variant_id = $3 AND owner_type = $4 AND payment_mode = $5
     AND month BETWEEN $6::date AND $7::date
     AND NOT EXISTS (
       SELECT 1 FROM market_observations o
        WHERE o.is_current AND o.quality = 'eligible' AND o.city = m.city
          AND o.variant_id = m.variant_id AND o.observed_on >= m.month
          AND o.observed_on < m.month + interval '1 month' AND ${SQL_BEHIND})
   ORDER BY month`;

const nameOf = (figure: Figure) => [figure.metric, figure.ownerType, figure.paymentMode].join("|");
const textOf = (key: MonthKey) => [key.city, key.variantId, key.month].join("|");

/** Works out one month again. Returns whether anything was different. */
async function rebuildMonth(client: PoolClient, key: MonthKey): Promise<boolean> {
  const { city, variantId, month } = key;
  await client.query(SQL_ONE_AT_A_TIME, [city, variantId, month]);
  const values = [city, variantId, firstDay(month), firstDay(addMonths(month, 1))];
  const figures = figuresOf((await client.query<Counted>(SQL_MONTH, values)).rows);
  const place = [city, variantId, firstDay(month)];
  const stored = (await client.query<Figure & { policy: number }>(SQL_STORED, place)).rows;

  const now = new Map(figures.map((figure) => [nameOf(figure), figure]));
  // Something counted here before and nothing does now: the row stays, and says so.
  for (const { metric, ownerType, paymentMode, ...old } of stored) {
    const gone = { metric, ownerType, paymentMode, median: null, sampleSize: 0, dealerCount: 0 };
    if (!now.has(nameOf({ ...old, ...gone }))) now.set(nameOf(gone), gone);
  }
  if (now.size === 0) return false;
  await client.query(SQL_SAVE, [...place, JSON.stringify([...now.values()]), POLICY_VERSION]);

  const before = new Map(stored.map((figure) => [nameOf(figure), figure]));
  return [...now].some(([name, figure]) => {
    const old = before.get(name);
    return (
      old?.median !== figure.median ||
      old.sampleSize !== figure.sampleSize ||
      old.dealerCount !== figure.dealerCount ||
      old.policy !== POLICY_VERSION
    );
  });
}

/** Always in the same order, so that two changes over the same months can't deadlock. */
export async function rebuildMonths(client: PoolClient, keys: MonthKey[]): Promise<number> {
  const unique = new Map(keys.map((key) => [textOf(key), key]));
  let changed = 0;
  for (const text of [...unique.keys()].sort()) {
    const key = unique.get(text);
    if (key && (await rebuildMonth(client, key))) changed += 1;
  }
  return changed;
}

export async function findTrend(pool: Pool, query: TrendQuery): Promise<StoredFigure[]> {
  const byPurchase = BY_PURCHASE.includes(query.metric);
  const { rows } = await pool.query<StoredFigure>(SQL_TREND, [
    ...[query.metric, query.city, query.variantId],
    byPurchase ? query.ownerType : "any",
    byPurchase ? query.paymentMode : "any",
    firstDay(query.from),
    firstDay(query.to),
  ]);
  return rows;
}
