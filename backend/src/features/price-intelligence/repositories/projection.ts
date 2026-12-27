/**
 * What the figures are made from, on a transaction the caller holds: a source is read again and stored
 * as an observation, and its months are worked out again.
 *
 * Locks, always in this order, and in order of their names within each step: the sources, their
 * showrooms, their RTOs, the months. Taking a purchase back goes through here too, so whoever comes
 * second reads what the first one left.
 */
import type { PoolClient } from "pg";
import { CITY_SQL, type MarketRecord } from "../../../shared/domain/market-source.js";
import { observe, type Completeness } from "../engine/eligibility.js";
import { monthOf } from "../engine/months.js";
import type { MonthKey, Observation, Origin } from "../models/market.model.js";
import { rebuildMonths } from "./aggregate.pg-repository.js";

/** Shared: many observations of one showroom or RTO at once, but none while it is relabelled. */
const SQL_SHARE = `SELECT pg_advisory_xact_lock_shared(hashtextextended($1, 0))`;
const SQL_ALONE = `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`;
const showroomLock = (id: string) => `market-showroom:${id}`;
const rtoLock = (code: string) => `market-rto:${code}`;

const SQL_EXCLUDED = `
  SELECT 1 FROM market_reviews
   WHERE source_type = $1 AND source_id = $2 AND status = 'excluded'`;
// Its own first; else what is known about the one it corrects.
const SQL_KNOWN = `
  SELECT rto_code AS "rtoCode", dealer_id AS "dealerId", dealer_certain AS "dealerCertain"
    FROM market_observations
   WHERE source_type = $1 AND source_id = ANY ($2::text[])
   ORDER BY source_id <> $3, dealer_id IS NULL, source_version LIMIT 1`;
const SQL_ORIGIN = `
  SELECT rto_code AS "rtoCode", dealer_id AS "dealerId", dealer_certain AS "dealerCertain"
    FROM market_origins WHERE source_type = $1 AND source_id = $2`;
const SQL_CITY = `SELECT ${CITY_SQL} AS city FROM rtos r WHERE r.code = $1`;
/** Asked for before that day: they had it then. */
const HAD_IT = (day: string) => `(b.created_at AT TIME ZONE 'Asia/Kolkata')::date <= ${day}`;
const SQL_DEALER = `
  SELECT b.dealer_id AS "dealerId", ${HAD_IT("$2::date")} AS "dealerCertain"
    FROM dealer_branches b JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
   WHERE b.showroom_id = $1 AND b.status = 'approved'`;

const KEY = `city, variant_id AS "variantId", to_char(observed_on, 'YYYY-MM') AS month`;
const SQL_WHERE_NOW = `
  SELECT ${KEY} FROM market_observations WHERE source_type = $1 AND source_id = $2 AND is_current`;
const SQL_RETIRE = `
  UPDATE market_observations SET is_current = false
   WHERE source_type = $1 AND source_id = $2 AND is_current AND source_version <> $3`;

const DETAILS = [
  ...["quality", "rto_code", "city", "dealer_id", "dealer_certain", "showroom_id", "variant_id"],
  ...["owner_type", "payment_mode", "observed_on", "payable_paise", "cash_discount_paise"],
  ...["benefits", "waiting_days", "delivery_days", "insurance_paise", "insurance_package"],
  ...["quoted_paise", "quote_match"],
];
const valuesOf = (one: Observation) => [
  ...[one.sourceType, one.sourceId, one.version, one.quality, one.rtoCode, one.city, one.dealerId],
  ...[one.dealerCertain, one.showroomId, one.variantId, one.ownerType, one.paymentMode],
  ...[one.observedOn, one.payablePaise, one.cashDiscountPaise, JSON.stringify(one.benefits)],
  ...[one.waitingDays, one.deliveryDays, one.insurancePaise, one.insurancePackage],
  ...[one.quotedPaise, one.quoteMatch],
];
const of = (row: string) => DETAILS.map((column) => `${row}.${column}`).join(", ");
const SQL_STORE = `
  INSERT INTO market_observations AS o (source_type, source_id, source_version, ${DETAILS.join(", ")})
  VALUES ($1, $2, $3, ${DETAILS.map((_, n) => `$${String(n + 4)}`).join(", ")})
  ON CONFLICT (source_type, source_id, source_version) DO UPDATE
     SET is_current = true, is_stale = false, recorded_at = now(),
         (${DETAILS.join(", ")}) = ROW(${of("EXCLUDED")})
   WHERE NOT o.is_current OR o.is_stale OR (${of("o")}) IS DISTINCT FROM (${of("EXCLUDED")})`;
// A buyer took it back: the amounts of its earlier versions go as well, and what a flag said of them.
const SQL_BLANK = `
  UPDATE market_observations
     SET payable_paise = NULL, cash_discount_paise = NULL, benefits = '[]', waiting_days = NULL,
         delivery_days = NULL, insurance_paise = NULL, insurance_package = NULL,
         quoted_paise = NULL, quote_match = NULL, quality = 'withdrawn'
   WHERE source_type = $1 AND source_id = $2 AND NOT is_current AND payable_paise IS NOT NULL`;
const SQL_BLANK_FLAG = `
  UPDATE market_reviews SET value_paise = NULL, deviation_bps = NULL, version = version + 1
   WHERE source_type = $1 AND source_id = $2 AND value_paise IS NOT NULL`;

const SQL_LINK = `
  UPDATE market_observations o SET dealer_id = b.dealer_id, dealer_certain = ${HAD_IT("o.observed_on")}
    FROM dealer_branches b JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
   WHERE o.showroom_id = $1 AND o.dealer_id IS NULL
     AND b.showroom_id = $1 AND b.status = 'approved'
  RETURNING ${KEY.replace("city", "o.city").replace("variant_id", "o.variant_id")}`;
const SQL_MISPLACED = `
  SELECT DISTINCT ${KEY} FROM market_observations WHERE rto_code = $1 AND city <> $2`;
const SQL_RELOCATE = `UPDATE market_observations SET city = $2 WHERE rto_code = $1 AND city <> $2`;

const inOrder = (names: string[]) => [...new Set(names)].sort();
async function lockAll(client: PoolClient, sql: string, names: string[]): Promise<void> {
  for (const name of inOrder(names)) await client.query(sql, [name]);
}

type Read = { record: MarketRecord; complete: Completeness };

/** Stores what these sources say now. The caller holds their locks and read them under those. */
export async function project(client: PoolClient, seen: readonly Read[]): Promise<boolean> {
  await lockAll(
    client,
    SQL_SHARE,
    seen.map(({ record }) => showroomLock(record.showroomId)),
  );
  const known = [];
  for (const one of seen) known.push({ ...one, origin: await originOf(client, one.record) });
  await lockAll(
    client,
    SQL_SHARE,
    known.map(({ origin }) => rtoLock(origin.rtoCode)),
  );

  const months: MonthKey[] = [];
  for (const { record, complete, origin } of known) {
    const { rows } = await client.query<{ city: string }>(SQL_CITY, [origin.rtoCode]);
    const city = rows[0]?.city;
    if (city === undefined) throw new Error(`no RTO ${origin.rtoCode}`);
    const source = [record.sourceType, record.sourceId];
    const excluded = ((await client.query(SQL_EXCLUDED, source)).rowCount ?? 0) > 0;
    const observation = observe(record, complete, excluded, { ...origin, city });
    const before = (await client.query<MonthKey>(SQL_WHERE_NOW, source)).rows;
    await client.query(SQL_RETIRE, [...source, record.version]);
    if (observation.payablePaise === null) {
      await client.query(SQL_BLANK, source);
      await client.query(SQL_BLANK_FLAG, source);
    }
    if ((await client.query(SQL_STORE, valuesOf(observation))).rowCount === 0) continue;
    const { variantId, observedOn } = observation;
    months.push(...before, { city, variantId, month: monthOf(observedOn) });
  }
  await rebuildMonths(client, months);
  return months.length > 0;
}

/** Whose showroom it was and where: as first recorded, else as it was when it was reviewed, so that no later owner or address takes it over. */
async function originOf(
  client: PoolClient,
  { sourceType, sourceId, replacesId, rtoCode, dealerId, showroomId, observedOn }: MarketRecord,
): Promise<Omit<Origin, "city">> {
  const ids = [sourceId, ...(replacesId === null ? [] : [replacesId])];
  type Known = Omit<Origin, "city">;
  const values = [sourceType, ids, sourceId];
  const known =
    (await client.query<Known>(SQL_KNOWN, values)).rows[0] ??
    (await client.query<Known>(SQL_ORIGIN, [sourceType, sourceId])).rows[0];
  const place = known?.rtoCode ?? rtoCode;
  // The source itself says whose offer it was: surer than whoever has the showroom.
  if (dealerId !== null) return { rtoCode: place, dealerId, dealerCertain: true };
  if (known?.dealerId) return known;
  const owner = (
    await client.query<Pick<Known, "dealerId" | "dealerCertain">>(SQL_DEALER, [
      showroomId,
      observedOn,
    ])
  ).rows[0];
  return { rtoCode: place, dealerId: null, dealerCertain: false, ...owner };
}

/**
 * The first dealer we know of for a showroom. What was recorded before counts as theirs, so that two
 * showrooms of one dealer aren't two votes, but only what is from their time says how accurate they are.
 */
export async function linkShowroom(client: PoolClient, showroomId: string): Promise<number> {
  await lockAll(client, SQL_ALONE, ["market-relabel"]);
  await lockAll(client, SQL_ALONE, [showroomLock(showroomId)]);
  return rebuildMonths(client, (await client.query<MonthKey>(SQL_LINK, [showroomId])).rows);
}

/** The RTO is part of another city now: all it ever had moves along. */
export async function relocate(client: PoolClient, rtoCode: string): Promise<number> {
  await lockAll(client, SQL_ALONE, ["market-relabel"]);
  await lockAll(client, SQL_ALONE, [rtoLock(rtoCode)]);
  const city = (await client.query<{ city: string }>(SQL_CITY, [rtoCode])).rows[0]?.city;
  if (city === undefined) return 0;
  const moved = (await client.query<MonthKey>(SQL_MISPLACED, [rtoCode, city])).rows;
  await client.query(SQL_RELOCATE, [rtoCode, city]);
  return rebuildMonths(client, [...moved, ...moved.map((key) => ({ ...key, city }))]);
}
