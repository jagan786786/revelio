/** REPOSITORY (Postgres): the shortlist. */
import type { Pool, PoolClient } from "pg";
import { lockOpenAccounts, withOpenAccount } from "../../../shared/database/open-account.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import type { MomentCursor } from "../../../shared/validation/fields.js";
import type { OffersChanged } from "../../../shared/domain/offers-changed.js";
import type { Look } from "../engine/price-news.js";
import {
  LOWER_PRICE,
  MORE_WATCHERS,
  PRICE_WANTED,
  type PriceMemory,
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
// alerts are turned on: nobody has looked yet, as the first look is where alerts start from, not
// news. Otherwise (a retry, or alerts turned off) what we know of its price stays.
const SAME_PURCHASE = `
  (w.deleted_at IS NULL AND w.owner_type = EXCLUDED.owner_type
   AND w.payment_mode = EXCLUDED.payment_mode)`;
const KEEPS_PRICE = `(${SAME_PURCHASE} AND w.price_alerts >= EXCLUDED.price_alerts)`;
const SQL_SAVE = `
  INSERT INTO wishlist_items AS w
    (user_id, variant_id, pincode, owner_type, payment_mode, price_alerts)
  VALUES ($1, $2, $3, $4, $5, $6)
  ON CONFLICT (user_id, variant_id, pincode) DO UPDATE
    SET owner_type = EXCLUDED.owner_type, payment_mode = EXCLUDED.payment_mode,
        price_alerts = EXCLUDED.price_alerts, version = w.version + 1,
        subscription = CASE WHEN ${SAME_PURCHASE} AND w.price_alerts = EXCLUDED.price_alerts
                            THEN w.subscription ELSE w.subscription + 1 END,
        lowest_paise = CASE WHEN ${KEEPS_PRICE} THEN w.lowest_paise END,
        lowest_offer_id = CASE WHEN ${KEEPS_PRICE} THEN w.lowest_offer_id END,
        seen_offer_ids = CASE WHEN ${KEEPS_PRICE} THEN w.seen_offer_ids END,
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

const WATCHED = `
  w.id, w.user_id AS "userId", w.variant_id AS "variantId", w.pincode,
  w.owner_type AS "ownerType", w.payment_mode AS "paymentMode", w.version`;
// Buyers with the same question come one after the other, so a page asks each question once.
const nextPage = (after: string, limit: string) => `
     AND (${after}::uuid IS NULL OR (w.variant_id, w.pincode, w.user_id) >
          (SELECT a.variant_id, a.pincode, a.user_id FROM wishlist_items a WHERE a.id = ${after}))
   ORDER BY w.variant_id, w.pincode, w.user_id LIMIT ${limit}`;
// As near as the Showrooms page shows by default.
const SQL_WATCHERS = `
  SELECT ${WATCHED}
    FROM wishlist_items w
    JOIN pincodes p ON p.pincode = w.pincode AND p.latitude IS NOT NULL
    JOIN showrooms s ON s.id = $2
   WHERE w.price_alerts AND w.deleted_at IS NULL
     AND (w.variant_id = $1
          OR ($1::text IS NULL AND w.variant_id IN
              (SELECT o.variant_id FROM showroom_offers o WHERE o.showroom_id = $2)))
     AND 2 * 6371 * asin(sqrt(
           power(sin(radians(s.latitude - p.latitude) / 2), 2)
           + cos(radians(p.latitude)) * cos(radians(s.latitude))
             * power(sin(radians(s.longitude - p.longitude) / 2), 2))) <= $3
     ${nextPage("$4", "$5")}`;
const SQL_UNCHECKED = `
  SELECT ${WATCHED}
    FROM wishlist_items w
   WHERE w.deleted_at IS NULL
     AND coalesce(w.checked_at, '-infinity')
         < date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'
     ${nextPage("$1", "$2")}`;

const SAME_ITEM = `
  user_id = $1 AND variant_id = $2 AND pincode = $3 AND owner_type = $4 AND payment_mode = $5
  AND deleted_at IS NULL`;
const SQL_VERSION = `SELECT version FROM wishlist_items WHERE ${SAME_ITEM}`;
const SQL_LOCK = `
  SELECT version, subscription, lowest_paise::float8 AS "lowestPaise",
         lowest_offer_id::float8 AS "lowestOfferId", seen_offer_ids::float8[] AS seen,
         price_alerts AND coalesce((SELECT np.price_drops FROM notification_preferences np
                                     WHERE np.user_id = $1 AND np.deleted_at IS NULL), true) AS alerts
    FROM wishlist_items WHERE ${SAME_ITEM} FOR UPDATE`;
// The showroom's next quote for the same kind of buyer, from the day quote $1 ended. Nobody waits for
// an approval longer than a week.
const SQL_REPLACEMENT = `
  SELECT CASE WHEN next.review = 'approved' THEN 'approved' ELSE 'waiting' END AS replacement
    FROM showroom_offers o
    JOIN showroom_offers next
      ON next.showroom_id = o.showroom_id AND next.variant_id = o.variant_id
     AND next.owner_type = o.owner_type AND lower(next.valid_during) = upper(o.valid_during)
     AND next.withdrawn_at IS NULL AND next.review IS DISTINCT FROM 'rejected'
   WHERE o.id = $1 AND o.withdrawn_at IS NULL AND o.review = 'approved'
     AND (next.review = 'approved'
          OR upper(o.valid_during) > (now() AT TIME ZONE 'Asia/Kolkata')::date - 7)`;
// A new version also when nothing is different: someone still holding an older look must look again.
const SQL_SETTLE = `
  UPDATE wishlist_items
     SET lowest_paise = $6, lowest_offer_id = $7, seen_offer_ids = $8::bigint[], checked_at = now(),
         version = version + 1
   WHERE ${SAME_ITEM}`;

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
          await askForPrice(client, { ...item, id: row.id, userId, version });
        }
        return { item: toItem(row), version };
      });
    } catch (error) {
      if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) return null;
      throw error;
    }
  }

  async list(userId: string, after: MomentCursor | null, limit: number) {
    const { rows } = await this.pool.query<Row & { addedAt: string }>(SQL_LIST, [
      ...[userId, after?.at, after?.id, limit],
    ]);
    return rows.map(({ addedAt, ...row }) => ({
      item: toItem(row),
      position: { at: addedAt, id: row.id },
    }));
  }

  async find(userId: string, variantId: string, pincode: string): Promise<WishlistItem | null> {
    const { rows } = await this.pool.query<Row>(SQL_FIND, [userId, variantId, pincode]);
    return rows[0] ? toItem(rows[0]) : null;
  }

  async remove(userId: string, variantId: string, pincode: string): Promise<void> {
    await this.pool.query(SQL_REMOVE, [userId, variantId, pincode]);
  }

  async findWatchers(change: OffersChanged, after: string | null, limit: number) {
    const { variantId, showroomId } = change;
    const values = [variantId ?? null, showroomId, NEARBY_RADIUS_KM, after, limit];
    return (await this.pool.query<Watched>(SQL_WATCHERS, values)).rows;
  }

  async findUnchecked(after: string | null, limit: number): Promise<Watched[]> {
    return (await this.pool.query<Watched>(SQL_UNCHECKED, [after, limit])).rows;
  }

  async findWatched(watched: Watched): Promise<Watched | null> {
    const { rows } = await this.pool.query<{ version: number }>(SQL_VERSION, keyOf(watched));
    return rows[0] ? { ...watched, version: rows[0].version } : null;
  }

  async settle(watched: Watched, look: (memory: PriceMemory) => Look): Promise<boolean> {
    const { userId, variantId, pincode, ownerType, paymentMode } = watched;
    return withTransaction(this.pool, async (client) => {
      if ((await lockOpenAccounts(client, [userId])).length === 0) return true;
      const { rows } = await client.query<LockedItem>(SQL_LOCK, keyOf(watched));
      const now = rows[0];
      // Taken off, or changed to another purchase, since: nothing to remember.
      if (!now) return true;
      if (now.version !== watched.version) return false;

      const { lowest, seen, news } = look(await memoryOf(client, now));
      await client.query(SQL_SETTLE, [
        ...keyOf(watched),
        ...[lowest?.payablePaise ?? null, lowest?.offerId ?? null, seen],
      ]);
      if (news && now.alerts) {
        const purchase = { variantId, pincode, ownerType, paymentMode };
        const { subscription } = now;
        const { offer, previousPaise } = news;
        await addToOutbox(client, {
          kind: LOWER_PRICE,
          payload: { userId, subscription, ...purchase, ...offer, previousPaise },
        });
      }
      return true;
    });
  }

  async wantPrice(watched: Watched): Promise<void> {
    await withTransaction(this.pool, (client) => askForPrice(client, watched));
  }

  async leaveRest({ showroomId, variantId }: OffersChanged, after: string): Promise<void> {
    const payload = { showroomId, ...(variantId !== undefined && { variantId }), after };
    await withTransaction(this.pool, (client) =>
      addToOutbox(client, { kind: MORE_WATCHERS, payload }),
    );
  }
}

type LockedItem = {
  version: number;
  subscription: number;
  alerts: boolean;
  lowestPaise: number | null;
  lowestOfferId: number | null;
  seen: number[] | null;
};

async function memoryOf(
  client: PoolClient,
  { lowestPaise, lowestOfferId, seen }: LockedItem,
): Promise<PriceMemory> {
  if (lowestPaise === null || lowestOfferId === null) {
    return { lowest: null, seen, replacement: "none" };
  }
  const { rows } = await client.query<Pick<PriceMemory, "replacement">>(SQL_REPLACEMENT, [
    lowestOfferId,
  ]);
  return {
    lowest: { offerId: lowestOfferId, payablePaise: lowestPaise },
    seen,
    replacement: rows[0]?.replacement ?? "none",
  };
}

const askForPrice = (client: PoolClient, watched: Watched): Promise<void> => {
  const { id, userId, variantId, pincode, ownerType, paymentMode, version } = watched;
  const payload = { id, userId, variantId, pincode, ownerType, paymentMode, version };
  return addToOutbox(client, { kind: PRICE_WANTED, payload });
};

const keyOf = ({ userId, variantId, pincode, ownerType, paymentMode }: Watched) => [
  ...[userId, variantId, pincode, ownerType, paymentMode],
];
