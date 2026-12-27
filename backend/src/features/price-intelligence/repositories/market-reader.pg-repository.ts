/** REPOSITORY (Postgres): what buyers' pages are made from. Only observations that count. */
import type { Pool } from "pg";
import type { IsoDate } from "../../../shared/utils/types.js";
import type { AccuracyRow, City, Counted, TrendQuery } from "../models/market.model.js";
import { findTrend, SQL_COUNTED } from "./aggregate.pg-repository.js";
import type { MarketReader } from "./market.repository.js";

const SQL_CITIES = `
  SELECT DISTINCT r.state_code || '-' || coalesce(r.city, r.district) AS id,
         coalesce(r.city, r.district) AS name, t.name AS "stateName"
    FROM showrooms s
    JOIN pincodes p ON p.pincode = s.pincode
    JOIN rtos r ON r.code = p.rto_code
    JOIN states t ON t.code = r.state_code
   WHERE s.is_active ORDER BY name, id`;
const SQL_QUOTES = `${SQL_COUNTED}
     AND o.source_type = 'showroom_offer' AND o.city = $1 AND o.variant_id = $2
     AND o.observed_on >= $3::date`;
// All of a dealer's showrooms are one dealer, by the name they applied with.
const SQL_PURCHASES = `
  SELECT coalesce(d.id::text, 'showroom:' || s.id) AS dealer,
         coalesce(d.business_name, s.name) AS "dealerName", o.payable_paise AS "paidPaise",
         o.quoted_paise AS "quotedPaise", o.quote_match AS match
    FROM market_observations o
    JOIN showrooms s ON s.id = o.showroom_id
    LEFT JOIN dealer_branches b ON b.showroom_id = s.id AND b.status = 'approved'
    LEFT JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL
   WHERE o.is_current AND o.quality = 'eligible' AND o.source_type = 'purchase_report'
     AND o.quote_match IS NOT NULL AND o.city = $1 AND o.observed_on >= $2::date`;

export class PostgresMarketReader implements MarketReader {
  constructor(private readonly pool: Pool) {}

  trend(query: TrendQuery) {
    return findTrend(this.pool, query);
  }

  async cities(): Promise<City[]> {
    return (await this.pool.query<City>(SQL_CITIES)).rows;
  }

  async quotesSince(city: string, variantId: string, since: IsoDate): Promise<Counted[]> {
    return (await this.pool.query<Counted>(SQL_QUOTES, [city, variantId, since])).rows;
  }

  async purchasesSince(city: string, since: IsoDate): Promise<AccuracyRow[]> {
    return (await this.pool.query<AccuracyRow>(SQL_PURCHASES, [city, since])).rows;
  }
}
