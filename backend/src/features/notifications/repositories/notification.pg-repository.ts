/**
 * REPOSITORY (Postgres): notifications. Parameterised SQL; every read and write is
 * `WHERE user_id = $1`. Each event is stored once per user (UNIQUE (user_id, dedupe_key)
 * with ON CONFLICT DO NOTHING), so a retried event or two servers handling it give one
 * notification. The new-quote fan-out is a single INSERT … SELECT: no loop, no N+1.
 */
import type { Pool } from "pg";
import { distanceKm, sameState } from "../../../shared/database/distance.js";
import { lockOpenAccounts, withOpenAccount } from "../../../shared/database/open-account.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { quoteVersions } from "../../../shared/database/quote-versions.js";
import { quoteForBuyer } from "../../../shared/database/quote-for-buyer.js";
import { offerOnShow, visibleOffer } from "../../../shared/database/visible-offer.js";
import { formatPaise, paise } from "../../../shared/utils/money.js";
import { NEARBY_RADIUS_KM } from "../../../shared/domain/nearby.js";
import {
  DEFAULT_PREFERENCES,
  NEW_QUOTE_LOOKBACK_DAYS,
  type LowerPriceFound,
  type NewNotification,
  type Notification,
  type NotificationPreferences,
  type QuotePublished,
} from "../models/notification.model.js";
import type { NotificationRepository } from "./notification.repository.js";

type Row = {
  id: string;
  kind: Notification["kind"];
  title: string;
  body: string;
  link: string | null;
  read_at: Date | null;
  created_at: Date;
};

const SQL_LIST = `
  SELECT id, kind, title, body, link, read_at, created_at
    FROM notifications WHERE user_id = $1 AND deleted_at IS NULL
   ORDER BY created_at DESC LIMIT $2`;

const SQL_UNREAD = `
  SELECT count(*)::int AS n FROM notifications
   WHERE user_id = $1 AND read_at IS NULL AND deleted_at IS NULL`;

// $2 null = all of the user's notifications.
const SQL_MARK_READ = `
  UPDATE notifications SET read_at = now()
   WHERE user_id = $1 AND read_at IS NULL AND deleted_at IS NULL AND ($2::uuid[] IS NULL OR id = ANY($2::uuid[]))`;

const SQL_PREFERENCES = `
  SELECT price_drops, enquiry_updates, weekly_digest, whatsapp_tips
    FROM notification_preferences WHERE user_id = $1 AND deleted_at IS NULL`;

// Price alerts turned off or on for everything: like doing it car by car.
const SQL_END_SUBSCRIPTIONS = `
  UPDATE wishlist_items SET subscription = subscription + 1
   WHERE user_id = $1 AND price_alerts AND deleted_at IS NULL
     AND $2 <> coalesce((SELECT price_drops FROM notification_preferences
                          WHERE user_id = $1 AND deleted_at IS NULL), true)`;
const SQL_SAVE_PREFERENCES = `
  INSERT INTO notification_preferences
    (user_id, price_drops, enquiry_updates, weekly_digest, whatsapp_tips)
  VALUES ($1, $2, $3, $4, $5)
  ON CONFLICT (user_id) DO UPDATE SET
    price_drops = EXCLUDED.price_drops, enquiry_updates = EXCLUDED.enquiry_updates,
    weekly_digest = EXCLUDED.weekly_digest, whatsapp_tips = EXCLUDED.whatsapp_tips,
    updated_at = now(), deleted_at = NULL`;

const SQL_ENQUIRY_UPDATE = `
  INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key)
  SELECT $1, 'enquiry_update', $2, $3, $4, $5
   WHERE coalesce((SELECT enquiry_updates FROM notification_preferences
                    WHERE user_id = $1 AND deleted_at IS NULL), true)
  ON CONFLICT (user_id, dedupe_key) DO NOTHING`;

const SQL_ADD = `
  INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key)
  VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (user_id, dedupe_key) DO NOTHING`;

// For the quote a buyer may have heard about already as a new one: that notification then says what
// it means to them, instead of a second one. Only while their price alerts are on.
const TODAY = "(now() AT TIME ZONE 'Asia/Kolkata')";
// Checked again now, not only when the alert was stored: the same subscription is still on, and this
// is still the lowest price (below: of a quote on show, and as near as it was). Locked, so that turning alerts off either comes first and is seen, or
// waits until the notification is there.
const SQL_STILL_WANTED = `
  SELECT 1 FROM wishlist_items
   WHERE user_id = $1 AND variant_id = $2 AND pincode = $3 AND subscription = $4
     AND lowest_paise = $5 AND price_alerts AND deleted_at IS NULL
     FOR SHARE`;
const SQL_LOWER_PRICE = `
  INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key)
  SELECT $1, 'lower_price',
         left(concat('Lower price: ', b.name, ' ', m.name, ' ', v.name), 140),
         left(concat(s.name, ', ', s.area, ' now quotes ', $9::text, ' on-road, ', $8::text, ' less than the lowest price before.'), 500),
         concat('/compare?car=', v.id, '&pincode=', $4::text, '&buyer=', $5::text,
                '&payment=', $6::text, '&radius=', $7::int, '&offer=', o.id),
         'new_quote:' || o.id
    FROM showroom_offers o
    JOIN showrooms s ON s.id = o.showroom_id
    JOIN variants v ON v.id = o.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE o.id = $2 AND o.variant_id = $3 AND ${offerOnShow(TODAY, "$10")}
     AND EXISTS (SELECT 1 FROM pincodes p
                  WHERE p.pincode = $4 AND ${sameState("s", "p")}
                    AND ${distanceKm("s", "p")} <= $7)
     AND coalesce((SELECT price_drops FROM notification_preferences
                    WHERE user_id = $1 AND deleted_at IS NULL), true)
  ON CONFLICT (user_id, dedupe_key) DO UPDATE
    SET kind = EXCLUDED.kind, title = EXCLUDED.title, body = EXCLUDED.body, link = EXCLUDED.link,
        read_at = NULL
  WHERE notifications.kind = 'new_quote'`;

const SQL_PRICED = `
  SELECT DISTINCT user_id FROM price_checks
   WHERE variant_id = $1 AND deleted_at IS NULL
     AND checked_at > now() - make_interval(days => $2)`;

// Buyers who priced this car ($2) in the last $4 days at a pincode within $3 km of the
// showroom ($1), unless they turned price alerts off. One row per buyer. Only if the quote ($5) is
// one they would see on the page the alert opens (visible-offer; $7 = the age limit), at a
// showroom that is listed, and only for the kinds of buyer who get to see this one of its quotes. The link carries the check it is about (their latest here), the same
// distance, and the quote, so the page can point it out or say what became of it. $6 = the buyers whose accounts are open (and locked).
// One at a time for a showroom's car, so that a quote and its correction see each other's alerts.
const SQL_ONE_AT_A_TIME = `
  SELECT pg_advisory_xact_lock(hashtextextended(concat('new_quote:', $1::text, ':', $2::text), 0))`;
// Nobody who was told about an earlier, wrong version of this quote is told again.
const SQL_NEW_QUOTE = `${quoteVersions("$5")}
  INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key)
  SELECT DISTINCT ON (pc.user_id)
         pc.user_id, 'new_quote',
         left(concat('New quote for the ', b.name, ' ', m.name, ' ', v.name), 140),
         left(concat(s.name, ', ', s.area,
           ' has a new on-road quote. See how it compares with other showrooms near you.'), 500),
         concat('/compare?car=', v.id, '&pincode=', pc.pincode, '&buyer=', pc.owner_type,
                '&payment=', pc.payment, '&radius=', $3::int, '&offer=', $5::bigint),
         'new_quote:' || $5::text
    FROM price_checks pc
    JOIN pincodes p ON p.pincode = pc.pincode
    JOIN showrooms s ON s.id = $1 AND s.is_active
    JOIN showroom_offers o ON o.id = $5::bigint AND ${visibleOffer(TODAY, "$7")}
    JOIN variants v ON v.id = pc.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
    LEFT JOIN notification_preferences np ON np.user_id = pc.user_id AND np.deleted_at IS NULL
   WHERE pc.variant_id = $2
     AND pc.user_id = ANY($6::text[])
     AND o.id = (SELECT best.id FROM (
                   SELECT o.id, o.owner_type FROM showroom_offers o
                    WHERE o.showroom_id = s.id AND o.variant_id = pc.variant_id
                      AND ${visibleOffer(TODAY, "$7")}) best
                  ORDER BY ${quoteForBuyer("best", "pc.owner_type")} LIMIT 1)
     AND NOT EXISTS (SELECT 1 FROM notifications told JOIN versions v2
                       ON told.dedupe_key = 'new_quote:' || v2.id
                      WHERE told.user_id = pc.user_id)
     AND pc.deleted_at IS NULL
     AND pc.checked_at > now() - make_interval(days => $4)
     AND coalesce(np.price_drops, true)
     AND p.latitude IS NOT NULL AND ${sameState("s", "p")}
     AND 2 * 6371 * asin(sqrt(
           power(sin(radians(s.latitude - p.latitude) / 2), 2)
           + cos(radians(p.latitude)) * cos(radians(s.latitude))
             * power(sin(radians(s.longitude - p.longitude) / 2), 2))) <= $3
   ORDER BY pc.user_id, pc.checked_at DESC
  ON CONFLICT (user_id, dedupe_key) DO NOTHING`;

export class PostgresNotificationRepository implements NotificationRepository {
  constructor(
    private readonly pool: Pool,
    /** As on the Showrooms page: buyers don't see a quote older than this. */
    private readonly hideQuotesAfterDays = 45,
  ) {}

  async list(userId: string, limit: number) {
    const [list, unread] = await Promise.all([
      this.pool.query<Row>(SQL_LIST, [userId, limit]),
      this.pool.query<{ n: number }>(SQL_UNREAD, [userId]),
    ]);
    return { notifications: list.rows.map(toNotification), unread: unread.rows[0]?.n ?? 0 };
  }

  async markRead(userId: string, ids: string[] | null): Promise<number> {
    const { rowCount } = await this.pool.query(SQL_MARK_READ, [userId, ids]);
    return rowCount ?? 0;
  }

  async getPreferences(userId: string): Promise<NotificationPreferences> {
    const { rows } = await this.pool.query<{
      price_drops: boolean;
      enquiry_updates: boolean;
      weekly_digest: boolean;
      whatsapp_tips: boolean;
    }>(SQL_PREFERENCES, [userId]);
    const row = rows[0];
    if (!row) return { ...DEFAULT_PREFERENCES };
    return {
      priceDrops: row.price_drops,
      enquiryUpdates: row.enquiry_updates,
      weeklyDigest: row.weekly_digest,
      whatsappTips: row.whatsapp_tips,
    };
  }

  async savePreferences(userId: string, p: NotificationPreferences): Promise<void> {
    const values = [userId, p.priceDrops, p.enquiryUpdates, p.weeklyDigest, p.whatsappTips];
    await withOpenAccount(this.pool, userId, async (client) => {
      await client.query(SQL_END_SUBSCRIPTIONS, [userId, p.priceDrops]);
      await client.query(SQL_SAVE_PREFERENCES, values);
    });
  }

  async addEnquiryUpdate(userId: string, n: NewNotification): Promise<boolean> {
    const values = [userId, n.title, n.body, n.link, n.dedupeKey];
    return this.insertForOpen(userId, SQL_ENQUIRY_UPDATE, values);
  }

  /** Whatever their settings are: for an answer to something they asked. */
  async add(userId: string, n: NewNotification): Promise<boolean> {
    const values = [userId, n.kind, n.title, n.body, n.link, n.dedupeKey];
    return this.insertForOpen(userId, SQL_ADD, values);
  }

  async addLowerPrice(event: LowerPriceFound): Promise<boolean> {
    const { userId, offerId, variantId, pincode, ownerType, paymentMode } = event;
    const { subscription, payablePaise } = event;
    return withTransaction(this.pool, async (client) => {
      if ((await lockOpenAccounts(client, [userId])).length === 0) return false;
      const wanted = await client.query(SQL_STILL_WANTED, [
        ...[userId, variantId, pincode, subscription, payablePaise],
      ]);
      if (wanted.rowCount === 0) return false;
      const { rowCount } = await client.query(SQL_LOWER_PRICE, [
        ...[userId, offerId, variantId, pincode, ownerType, paymentMode, NEARBY_RADIUS_KM],
        formatPaise(paise(event.previousPaise - payablePaise)),
        formatPaise(payablePaise),
        this.hideQuotesAfterDays,
      ]);
      return (rowCount ?? 0) > 0;
    });
  }

  /** Nothing for an account closed since. */
  private insertForOpen(userId: string, sql: string, values: unknown[]): Promise<boolean> {
    return withTransaction(this.pool, async (client) => {
      if ((await lockOpenAccounts(client, [userId])).length === 0) return false;
      const { rowCount } = await client.query(sql, values);
      return (rowCount ?? 0) > 0;
    });
  }

  async addNewQuote(event: QuotePublished): Promise<number> {
    return withTransaction(this.pool, async (client) => {
      const { rows } = await client.query<{ user_id: string }>(SQL_PRICED, [
        event.variantId,
        NEW_QUOTE_LOOKBACK_DAYS,
      ]);
      const open = await lockOpenAccounts(
        client,
        rows.map((row) => row.user_id),
      );
      await client.query(SQL_ONE_AT_A_TIME, [event.showroomId, event.variantId]);
      const { rowCount } = await client.query(SQL_NEW_QUOTE, [
        event.showroomId,
        event.variantId,
        NEARBY_RADIUS_KM,
        NEW_QUOTE_LOOKBACK_DAYS,
        event.offerId,
        open,
        this.hideQuotesAfterDays,
      ]);
      return rowCount ?? 0;
    });
  }
}

function toNotification(row: Row): Notification {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.read_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  };
}
