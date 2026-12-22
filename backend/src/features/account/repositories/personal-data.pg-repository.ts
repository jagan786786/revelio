/**
 * REPOSITORY (Postgres): every table that holds personal data, in ONE list, so access and
 * erasure can't miss one. An integration test fails if a table with a `user_id` column is
 * added without being listed here.
 *
 * Erasure runs in one transaction: all of a user's rows go, or none do.
 */
import type { Pool } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { PersonalDataStore } from "../models/personal-data.model.js";

/**
 * Table → the columns a person gets in their export (internal keys left out). The
 * table and column names are fixed text, never input; the user id is always a parameter.
 */
export const PERSONAL_DATA_TABLES = Object.freeze({
  enquiries: `id, showroom_id, variant_id, offer_id, buyer_name, phone, preferred_contact,
              message, status, consented_at, status_changed_at, created_at`,
  price_checks: `variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise,
                 checked_at`,
  notifications: `id, kind, title, body, link, read_at, created_at`,
  notification_preferences: `price_drops, enquiry_updates, weekly_digest, whatsapp_tips,
                             updated_at`,
} as const);

type Table = keyof typeof PERSONAL_DATA_TABLES;
const TABLES = Object.keys(PERSONAL_DATA_TABLES) as Table[];

const SQL_EXPORT: Record<Table, string> = Object.fromEntries(
  TABLES.map((t) => [t, `SELECT ${PERSONAL_DATA_TABLES[t]} FROM ${t} WHERE user_id = $1`]),
) as Record<Table, string>;

const SQL_ERASE: Record<Table, string> = Object.fromEntries(
  TABLES.map((t) => [t, `DELETE FROM ${t} WHERE user_id = $1`]),
) as Record<Table, string>;

export class PostgresPersonalDataStore implements PersonalDataStore {
  constructor(private readonly pool: Pool) {}

  async export(userId: string): Promise<Record<string, unknown[]>> {
    const entries = await Promise.all(
      TABLES.map(async (table) => {
        const { rows } = await this.pool.query(SQL_EXPORT[table], [userId]);
        return [table, rows] as const;
      }),
    );
    return Object.fromEntries(entries);
  }

  erase(userId: string): Promise<Record<string, number>> {
    return withTransaction(this.pool, async (client) => {
      const deleted: Record<string, number> = {};
      for (const table of TABLES) {
        const { rowCount } = await client.query(SQL_ERASE[table], [userId]);
        deleted[table] = rowCount ?? 0;
      }
      return deleted;
    });
  }
}
