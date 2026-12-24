/**
 * What a database holds, in a form two databases can be compared by: how many rows each table
 * has, a fingerprint of the price history, and what a few known cars cost. Taken with a backup
 * and again from its restored copy, any difference means the restore can't be trusted.
 */
import type { Pool, PoolClient } from "pg";
import {
  FairPriceService,
  PostgresFairPriceRepository,
  toFairPriceJson,
} from "../features/fair-price/index.js";
import { OWNER_TYPES, PAYMENT_MODES } from "../shared/domain/purchase.js";
import { todayInIndia } from "../shared/utils/time.js";

export type Manifest = {
  takenAt: string;
  /** The day the known prices were worked out for. */
  asOf: string;
  rows: Record<string, number>;
  priceHistory: string;
  /** "car, pincode, buyer, payment" → the whole price, line by line. */
  knownPrices: Record<string, unknown>;
};

const KNOWN_PRICES = 5;

// Every version ever published, withdrawn ones included, and every quote with its lines.
const SQL_PRICE_HISTORY = `
  SELECT md5(concat(
    (SELECT string_agg(p::text, '|' ORDER BY p.id) FROM ex_showroom_prices p),
    (SELECT string_agg(o::text, '|' ORDER BY o.id) FROM showroom_offers o),
    (SELECT string_agg(c::text, '|' ORDER BY c.offer_id, c.code) FROM showroom_offer_charges c),
    (SELECT string_agg(r::text, '|' ORDER BY r.id) FROM tax_rules r))) AS fingerprint`;

const SQL_TABLES = `
  SELECT table_name AS name FROM information_schema.tables
   WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`;

const SQL_KNOWN_CASES = `
  SELECT p.variant_id AS "variantId", min(pin.pincode) AS pincode
    FROM ex_showroom_prices p
    JOIN variants v ON v.id = p.variant_id AND v.is_active
    JOIN rtos r ON r.state_code = p.state_code
    JOIN pincodes pin ON pin.rto_code = r.code
   WHERE p.withdrawn_at IS NULL AND p.valid_during @> $1::date
   GROUP BY p.variant_id, p.state_code ORDER BY p.variant_id, p.state_code LIMIT $2`;

/** `client`: reads everything on this one connection, so on one snapshot if it holds one. */
export async function takeManifest(
  client: PoolClient,
  asOf = todayInIndia(new Date()),
): Promise<Manifest> {
  const rows: Record<string, number> = {};
  for (const { name } of (await client.query<{ name: string }>(SQL_TABLES)).rows) {
    const quoted = client.escapeIdentifier(name);
    const { rows: counted } = await client.query<{ n: number }>(
      // eslint-disable-next-line no-restricted-syntax -- a name from the catalog, quoted; can't be $1
      `SELECT count(*) AS n FROM ${quoted}`,
    );
    rows[name] = counted[0]?.n ?? 0;
  }
  const history = await client.query<{ fingerprint: string }>(SQL_PRICE_HISTORY);

  const prices = new FairPriceService(new PostgresFairPriceRepository(oneAtATime(client)));
  const cases = await client.query<{ variantId: string; pincode: string }>(SQL_KNOWN_CASES, [
    asOf,
    KNOWN_PRICES,
  ]);
  const knownPrices: Record<string, unknown> = {};
  for (const { variantId, pincode } of cases.rows) {
    for (const ownerType of OWNER_TYPES) {
      for (const paymentMode of PAYMENT_MODES) {
        const price = await prices.calculate({ variantId, pincode, ownerType, paymentMode, asOf });
        const name = [variantId, pincode, ownerType, paymentMode].join(", ");
        knownPrices[name] = toFairPriceJson(price);
      }
    }
  }
  return {
    takenAt: new Date().toISOString(),
    asOf,
    rows,
    priceHistory: history.rows[0]?.fingerprint ?? "",
    knownPrices,
  };
}

/** The price service asks several things at once; one connection answers them in turn. */
function oneAtATime(client: PoolClient): Pick<Pool, "query"> {
  let last: Promise<unknown> = Promise.resolve();
  const query = (text: string, values?: unknown[]) => {
    const next = last.then(() => client.query(text, values));
    last = next.catch(() => undefined);
    return next;
  };
  return { query: query as Pool["query"] };
}

/** Every difference, in words. Empty = the copy holds what the backup held. */
export function compareManifests(backup: Manifest, restored: Manifest): string[] {
  const differences: string[] = [];
  for (const table of new Set([...Object.keys(backup.rows), ...Object.keys(restored.rows)])) {
    const [had, has] = [backup.rows[table], restored.rows[table]];
    if (had !== has) {
      differences.push(`${table}: ${String(had ?? "no table")} rows, now ${String(has ?? "none")}`);
    }
  }
  if (backup.priceHistory !== restored.priceHistory) differences.push("the price history differs");
  if (Object.keys(backup.knownPrices).length === 0) {
    differences.push("the backup has no known price to check");
  }
  for (const [name, price] of Object.entries(backup.knownPrices)) {
    if (JSON.stringify(price) !== JSON.stringify(restored.knownPrices[name])) {
      differences.push(`the price differs for ${name}`);
    }
  }
  return differences;
}
