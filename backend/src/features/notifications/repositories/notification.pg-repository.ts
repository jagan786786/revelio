/**
 * REPOSITORY (Postgres): notifications. Parameterised SQL; every read and write is
 * `WHERE user_id = $1`. Each event is stored once per user (UNIQUE (user_id, dedupe_key)
 * with ON CONFLICT DO NOTHING), so a retried event or two servers handling it give one
 * notification. The new-quote fan-out is a single INSERT … SELECT: no loop, no N+1.
 */
import type { Pool } from "pg";
import {
  DEFAULT_PREFERENCES,
  NEW_QUOTE_LOOKBACK_DAYS,
  NEW_QUOTE_RADIUS_KM,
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

// Buyers who priced this car ($2) in the last $4 days at a pincode within $3 km of the
// showroom ($1), if the quote ($5) still stands, unless they turned price alerts off. One row per buyer.
const SQL_NEW_QUOTE = `
  INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key)
  SELECT DISTINCT ON (pc.user_id)
         pc.user_id, 'new_quote',
         left(concat('New quote for the ', b.name, ' ', m.name, ' ', v.name), 140),
         left(concat(s.name, ', ', s.area,
           ' has a new on-road quote. See how it compares with other showrooms near you.'), 500),
         '/compare?car=' || v.id,
         'new_quote:' || $5::text
    FROM price_checks pc
    JOIN pincodes p ON p.pincode = pc.pincode
    JOIN showrooms s ON s.id = $1
    JOIN showroom_offers o ON o.id = $5::bigint AND o.withdrawn_at IS NULL
    JOIN variants v ON v.id = pc.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
    LEFT JOIN notification_preferences np ON np.user_id = pc.user_id AND np.deleted_at IS NULL
   WHERE pc.variant_id = $2
     AND pc.deleted_at IS NULL
     AND pc.checked_at > now() - make_interval(days => $4)
     AND coalesce(np.price_drops, true)
     AND p.latitude IS NOT NULL
     AND 2 * 6371 * asin(sqrt(
           power(sin(radians(s.latitude - p.latitude) / 2), 2)
           + cos(radians(p.latitude)) * cos(radians(s.latitude))
             * power(sin(radians(s.longitude - p.longitude) / 2), 2))) <= $3
   ORDER BY pc.user_id
  ON CONFLICT (user_id, dedupe_key) DO NOTHING`;

export class PostgresNotificationRepository implements NotificationRepository {
  constructor(private readonly pool: Pool) {}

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
    await this.pool.query(SQL_SAVE_PREFERENCES, [
      userId,
      p.priceDrops,
      p.enquiryUpdates,
      p.weeklyDigest,
      p.whatsappTips,
    ]);
  }

  async addEnquiryUpdate(userId: string, n: NewNotification): Promise<boolean> {
    const { rowCount } = await this.pool.query(SQL_ENQUIRY_UPDATE, [
      userId,
      n.title,
      n.body,
      n.link,
      n.dedupeKey,
    ]);
    return (rowCount ?? 0) > 0;
  }

  async addNewQuote(event: QuotePublished): Promise<number> {
    const { rowCount } = await this.pool.query(SQL_NEW_QUOTE, [
      event.showroomId,
      event.variantId,
      NEW_QUOTE_RADIUS_KM,
      NEW_QUOTE_LOOKBACK_DAYS,
      event.offerId,
    ]);
    return rowCount ?? 0;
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
