/**
 * npm run db:retire-demo: takes the made-up cars, prices, showrooms and quotes that `db:seed` used to
 * load off the pages of a database that has them. Nothing is deleted: quotes and prices are withdrawn,
 * showrooms and cars hidden. What staff entered themselves stays, and so does a car with a real price.
 */
import type { Pool } from "pg";
import { announceMarketSource } from "../shared/domain/market-source.js";
import { withTransaction } from "../shared/database/transaction.js";

const REASON = "Made-up demo data";
const SHOWROOMS = [
  ...["sri-venkateshwara", "deccan-auto", "metro-motors"],
  ...["kukatpally-auto", "city-motors", "lakshmi-motors"],
];
const CARS = ["thar-lx-4wd-at", "creta-sx-o", "nexon-creative-plus", "nexon-ev-creative-45"];

const SQL_QUOTES = `
  UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = $1, version = version + 1
   WHERE created_by = 'seed' AND withdrawn_at IS NULL RETURNING id::text AS id, version`;
const SQL_PRICES = `
  UPDATE ex_showroom_prices SET withdrawn_at = now(), withdrawn_reason = $1
   WHERE created_by = 'seed' AND withdrawn_at IS NULL`;
const SQL_SHOWROOMS = `
  UPDATE showrooms SET is_active = false, version = version + 1
   WHERE id = ANY($1::text[]) AND is_active`;
const SQL_CARS = `
  UPDATE variants v SET is_active = false
   WHERE v.id = ANY($1::text[]) AND v.is_active
     AND NOT EXISTS (SELECT 1 FROM ex_showroom_prices p
                      WHERE p.variant_id = v.id AND p.withdrawn_at IS NULL)`;

export type Retired = { quotes: number; prices: number; showrooms: number; cars: number };

export function retireDemo(pool: Pool): Promise<Retired> {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query<{ id: string; version: number }>(SQL_QUOTES, [REASON]);
    for (const { id, version } of rows) {
      await announceMarketSource(client, { sourceType: "showroom_offer", sourceId: id, version });
    }
    const count = async (sql: string, value: unknown) =>
      (await client.query(sql, [value])).rowCount ?? 0;
    return {
      quotes: rows.length,
      prices: await count(SQL_PRICES, REASON),
      showrooms: await count(SQL_SHOWROOMS, SHOWROOMS),
      cars: await count(SQL_CARS, CARS),
    };
  });
}
