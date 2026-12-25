/** REPOSITORY (Postgres): the shortlist. */
import type { Pool } from "pg";
import { lockOpenAccounts, withOpenAccount } from "../../../shared/database/open-account.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import {
  LOWER_PRICE,
  PRICE_WANTED,
  type LowestOffer,
  type ShortlistedPurchase,
  type Watched,
  type WishlistItem,
} from "../models/wishlist.model.js";
import type { WishlistRepository } from "./wishlist.repository.js";

const COLUMNS = `
  w.id, w.variant_id AS "variantId", w.pincode, w.owner_type AS "ownerType",
  w.payment_mode AS "paymentMode", w.price_alerts AS "priceAlerts",
  w.lowest_paise::float8 AS "lowestPaise", w.created_at AS "createdAt",
  (SELECT concat_ws(' ', b.name, m.name, v.name)
     FROM variants v JOIN models m ON m.id = v.model_id JOIN brands b ON b.id = m.brand_id
    WHERE v.id = w.variant_id) AS "variantName"`;

// A car taken off and put back is new again: at the top, with its own alert choice. So is one whose
// alerts are turned on: no lowest price yet, as the first one found is where alerts start from, not
// news. Otherwise (a retry, or alerts turned off) the price we have stays.
const SQL_SAVE = `
  INSERT INTO wishlist_items AS w
    (user_id, variant_id, pincode, owner_type, payment_mode, price_alerts)
  VALUES ($1, $2, $3, $4, $5, $6)
  ON CONFLICT (user_id, variant_id, pincode) DO UPDATE
    SET owner_type = EXCLUDED.owner_type, payment_mode = EXCLUDED.payment_mode,
        price_alerts = EXCLUDED.price_alerts, version = w.version + 1,
        lowest_paise = CASE WHEN w.deleted_at IS NULL AND w.owner_type = EXCLUDED.owner_type
                             AND w.payment_mode = EXCLUDED.payment_mode
                             AND w.price_alerts >= EXCLUDED.price_alerts
                            THEN w.lowest_paise END,
        created_at = CASE WHEN w.deleted_at IS NULL THEN w.created_at ELSE now() END,
        updated_at = now(), deleted_at = NULL
  RETURNING ${COLUMNS}, w.version`;
const SQL_LIST = `
  SELECT ${COLUMNS},
         to_char(w.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "addedAt"
    FROM wishlist_items w WHERE w.user_id = $1 AND w.deleted_at IS NULL
     AND ($2::timestamptz IS NULL OR (w.created_at, w.id) < ($2::timestamptz, $3::uuid))
   ORDER BY w.created_at DESC, w.id DESC LIMIT $4`;
const SQL_FIND = `
  SELECT ${COLUMNS} FROM wishlist_items w
   WHERE w.user_id = $1 AND w.variant_id = $2 AND w.pincode = $3 AND w.deleted_at IS NULL`;
const SQL_REMOVE = `
  UPDATE wishlist_items SET deleted_at = now(), price_alerts = false
   WHERE user_id = $1 AND variant_id = $2 AND pincode = $3 AND deleted_at IS NULL`;

// As near as the Showrooms page shows by default. The setting for price alerts counts for all.
const SQL_WATCHERS = `
  SELECT w.user_id AS "userId", w.variant_id AS "variantId", w.pincode,
         w.owner_type AS "ownerType", w.payment_mode AS "paymentMode", w.version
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

const SAME_ITEM = `
  user_id = $1 AND variant_id = $2 AND pincode = $3 AND owner_type = $4 AND payment_mode = $5
  AND deleted_at IS NULL`;
const SQL_VERSION = `SELECT version FROM wishlist_items WHERE ${SAME_ITEM}`;
const SQL_LOCK = `
  SELECT version, price_alerts AS alerts, lowest_paise::float8 AS previous
    FROM wishlist_items WHERE ${SAME_ITEM} FOR UPDATE`;
// A new version also when the price is the same, or gone: someone still holding an older one must look again.
const SQL_LOWEST = `
  UPDATE wishlist_items SET lowest_paise = $4, version = version + 1
   WHERE user_id = $1 AND variant_id = $2 AND pincode = $3`;

const FOREIGN_KEY_VIOLATION = "23503";
type Row = Omit<WishlistItem, "createdAt"> & { createdAt: Date };
const toItem = (row: Row): WishlistItem => ({ ...row, createdAt: row.createdAt.toISOString() });

export class PostgresWishlistRepository implements WishlistRepository {
  constructor(private readonly pool: Pool) {}

  async save(
    userId: string,
    item: ShortlistedPurchase & { priceAlerts: boolean },
  ): Promise<{ item: WishlistItem; version: number } | null> {
    const { variantId, pincode, ownerType, paymentMode, priceAlerts } = item;
    const values = [userId, variantId, pincode, ownerType, paymentMode, priceAlerts];
    try {
      return await withOpenAccount(this.pool, userId, async (client) => {
        const { rows } = await client.query<Row & { version: number }>(SQL_SAVE, values);
        if (!rows[0]) return null;
        const { version, ...row } = rows[0];
        if (row.lowestPaise === null) {
          const payload = { userId, variantId, pincode, ownerType, paymentMode, version };
          await addToOutbox(client, { kind: PRICE_WANTED, payload });
        }
        return { item: toItem(row), version };
      });
    } catch (error) {
      if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) return null;
      throw error;
    }
  }

  async list(userId: string, after: string | null, limit: number) {
    const [addedAfter, id] = after?.split("_") ?? [];
    const { rows } = await this.pool.query<Row & { addedAt: string }>(SQL_LIST, [
      ...[userId, addedAfter, id, limit],
    ]);
    return rows.map(({ addedAt, ...row }) => ({
      item: toItem(row),
      position: `${addedAt}_${row.id}`,
    }));
  }

  async find(userId: string, variantId: string, pincode: string): Promise<WishlistItem | null> {
    const { rows } = await this.pool.query<Row>(SQL_FIND, [userId, variantId, pincode]);
    return rows[0] ? toItem(rows[0]) : null;
  }

  async remove(userId: string, variantId: string, pincode: string): Promise<void> {
    await this.pool.query(SQL_REMOVE, [userId, variantId, pincode]);
  }

  async findWatchers(variantId: string, showroomId: string): Promise<Watched[]> {
    const values = [variantId, showroomId, NEARBY_RADIUS_KM];
    return (await this.pool.query<Watched>(SQL_WATCHERS, values)).rows;
  }

  async findWatched(watched: Watched): Promise<Watched | null> {
    const { rows } = await this.pool.query<{ version: number }>(SQL_VERSION, keyOf(watched));
    return rows[0] ? { ...watched, version: rows[0].version } : null;
  }

  async recordLowest(watched: Watched, lowest: LowestOffer | null): Promise<boolean> {
    const { userId, variantId, pincode, ownerType, paymentMode } = watched;
    return withTransaction(this.pool, async (client) => {
      if ((await lockOpenAccounts(client, [userId])).length === 0) return true;
      const { rows } = await client.query<{
        version: number;
        alerts: boolean;
        previous: number | null;
      }>(SQL_LOCK, keyOf(watched));
      const now = rows[0];
      // Taken off, or changed to another purchase, since: nothing to remember.
      if (!now) return true;
      if (now.version !== watched.version) return false;
      await client.query(SQL_LOWEST, [userId, variantId, pincode, lowest?.payablePaise ?? null]);
      if (!lowest) return true;
      const { offerId, payablePaise } = lowest;
      const { previous } = now;
      if (now.alerts && previous !== null && payablePaise < previous) {
        const purchase = { variantId, pincode, ownerType, paymentMode };
        await addToOutbox(client, {
          kind: LOWER_PRICE,
          payload: { userId, ...purchase, offerId, payablePaise, previousPaise: previous },
        });
      }
      return true;
    });
  }
}

const keyOf = ({ userId, variantId, pincode, ownerType, paymentMode }: Watched) => [
  ...[userId, variantId, pincode, ownerType, paymentMode],
];
