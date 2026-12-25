/** REPOSITORY (Postgres): the shortlist. */
import type { Pool } from "pg";
import { lockOpenAccounts, withOpenAccount } from "../../../shared/database/open-account.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import {
  LOWER_PRICE,
  type LowestOffer,
  type ShortlistedPurchase,
  type Watcher,
  type WishlistItem,
} from "../models/wishlist.model.js";
import type { WishlistRepository } from "./wishlist.repository.js";

const COLUMNS = `
  w.variant_id AS "variantId", w.pincode, w.owner_type AS "ownerType",
  w.payment_mode AS "paymentMode", w.price_alerts AS "priceAlerts",
  w.lowest_paise::float8 AS "lowestPaise", w.created_at AS "createdAt",
  (SELECT concat_ws(' ', b.name, m.name, v.name)
     FROM variants v JOIN models m ON m.id = v.model_id JOIN brands b ON b.id = m.brand_id
    WHERE v.id = w.variant_id) AS "variantName"`;

// A car taken off and put back is new again: at the top, with its own alert choice.
const SQL_SAVE = `
  WITH saved AS (
    INSERT INTO wishlist_items AS w
      (user_id, variant_id, pincode, owner_type, payment_mode, price_alerts, lowest_paise)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (user_id, variant_id, pincode) DO UPDATE
      SET owner_type = EXCLUDED.owner_type, payment_mode = EXCLUDED.payment_mode,
          price_alerts = EXCLUDED.price_alerts, lowest_paise = EXCLUDED.lowest_paise,
          created_at = CASE WHEN w.deleted_at IS NULL THEN w.created_at ELSE now() END,
          updated_at = now(), deleted_at = NULL
    RETURNING *)
  SELECT ${COLUMNS} FROM saved w`;
const SQL_LIST = `
  SELECT ${COLUMNS} FROM wishlist_items w WHERE w.user_id = $1 AND w.deleted_at IS NULL
   ORDER BY w.created_at DESC, w.variant_id, w.pincode LIMIT $2`;
const SQL_REMOVE = `
  UPDATE wishlist_items SET deleted_at = now(), price_alerts = false
   WHERE user_id = $1 AND variant_id = $2 AND pincode = $3 AND deleted_at IS NULL`;

// As near as the Showrooms page shows by default. The setting for price alerts counts for all.
const SQL_WATCHERS = `
  SELECT w.user_id AS "userId", w.variant_id AS "variantId", w.pincode,
         w.owner_type AS "ownerType", w.payment_mode AS "paymentMode"
    FROM wishlist_items w
    JOIN pincodes p ON p.pincode = w.pincode AND p.latitude IS NOT NULL
    JOIN showrooms s ON s.id = $2
    LEFT JOIN notification_preferences np ON np.user_id = w.user_id AND np.deleted_at IS NULL
   WHERE w.variant_id = $1 AND w.price_alerts AND w.deleted_at IS NULL
     AND coalesce(np.price_drops, true)
     AND 2 * 6371 * asin(sqrt(
           power(sin(radians(s.latitude - p.latitude) / 2), 2)
           + cos(radians(p.latitude)) * cos(radians(s.latitude))
             * power(sin(radians(s.longitude - p.longitude) / 2), 2))) <= $3
   ORDER BY w.user_id, w.pincode`;

const SQL_LOCK = `
  SELECT lowest_paise::float8 AS previous FROM wishlist_items
   WHERE user_id = $1 AND variant_id = $2 AND pincode = $3 AND owner_type = $4 AND payment_mode = $5
     AND price_alerts AND deleted_at IS NULL FOR UPDATE`;
const SQL_LOWEST = `
  UPDATE wishlist_items SET lowest_paise = $4
   WHERE user_id = $1 AND variant_id = $2 AND pincode = $3`;

const FOREIGN_KEY_VIOLATION = "23503";
type Row = Omit<WishlistItem, "createdAt"> & { createdAt: Date };
const toItem = (row: Row): WishlistItem => ({ ...row, createdAt: row.createdAt.toISOString() });

export class PostgresWishlistRepository implements WishlistRepository {
  constructor(private readonly pool: Pool) {}

  async save(
    userId: string,
    item: ShortlistedPurchase & { priceAlerts: boolean },
    lowestPaise: number | null,
  ): Promise<WishlistItem | null> {
    const { variantId, pincode, ownerType, paymentMode, priceAlerts } = item;
    const values = [userId, variantId, pincode, ownerType, paymentMode, priceAlerts, lowestPaise];
    try {
      const { rows } = await withOpenAccount(this.pool, userId, (client) =>
        client.query<Row>(SQL_SAVE, values),
      );
      return rows[0] ? toItem(rows[0]) : null;
    } catch (error) {
      if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) return null;
      throw error;
    }
  }

  async list(userId: string, limit: number): Promise<WishlistItem[]> {
    const { rows } = await this.pool.query<Row>(SQL_LIST, [userId, limit]);
    return rows.map(toItem);
  }

  async remove(userId: string, variantId: string, pincode: string): Promise<void> {
    await this.pool.query(SQL_REMOVE, [userId, variantId, pincode]);
  }

  async findWatchers(variantId: string, showroomId: string): Promise<Watcher[]> {
    const values = [variantId, showroomId, NEARBY_RADIUS_KM];
    return (await this.pool.query<Watcher>(SQL_WATCHERS, values)).rows;
  }

  async recordLowest(watcher: Watcher, lowest: LowestOffer): Promise<void> {
    const { userId, variantId, pincode, ownerType, paymentMode } = watcher;
    await withTransaction(this.pool, async (client) => {
      if ((await lockOpenAccounts(client, [userId])).length === 0) return;
      const { rows } = await client.query<{ previous: number | null }>(SQL_LOCK, [
        ...[userId, variantId, pincode, ownerType, paymentMode],
      ]);
      // Taken off, or changed to another purchase, since the event.
      if (!rows[0]) return;
      const { previous } = rows[0];
      if (previous === lowest.payablePaise) return;
      await client.query(SQL_LOWEST, [userId, variantId, pincode, lowest.payablePaise]);
      if (previous === null || lowest.payablePaise > previous) return;
      const { offerId, payablePaise } = lowest;
      await addToOutbox(client, {
        kind: LOWER_PRICE,
        payload: { ...watcher, offerId, payablePaise, previousPaise: previous },
      });
    });
  }
}
