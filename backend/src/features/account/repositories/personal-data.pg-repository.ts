/**
 * REPOSITORY (Postgres): every table that holds personal data, in ONE place, so access and
 * erasure can't miss one. An integration test fails if a table with a `user_id` or
 * `created_by` column is added without being listed here.
 *
 * - PERSONAL_DATA_TABLES: rows that belong to the person (`user_id`); erasure deletes them.
 * - AUTHORED_TABLES: shared reference data an admin entered (`created_by`): prices and
 *   showroom quotes every buyer relies on. Erasure keeps the record and removes the link to
 *   the person (`created_by` → 'erased'); the export lists what they entered.
 *
 * Erasure runs in one transaction: all of it happens, or none does.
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

/** Table → the columns exported for records the person entered as an admin. */
export const AUTHORED_TABLES = Object.freeze({
  ex_showroom_prices: `id, variant_id, state_code, amount_paise, lower(valid_during) AS valid_from,
                       source, created_at`,
  showroom_offers: `id, showroom_id, variant_id, lower(valid_during) AS valid_from, source,
                    collected_on, created_at`,
} as const);

/** What `created_by` becomes once the person is erased. */
export const ERASED_AUTHOR = "erased";

type Table = keyof typeof PERSONAL_DATA_TABLES;
type AuthoredTable = keyof typeof AUTHORED_TABLES;
const AUTHORED = Object.keys(AUTHORED_TABLES) as AuthoredTable[];

const SQL_EXPORT_AUTHORED: Record<AuthoredTable, string> = Object.fromEntries(
  AUTHORED.map((t) => [t, `SELECT ${AUTHORED_TABLES[t]} FROM ${t} WHERE created_by = $1`]),
) as Record<AuthoredTable, string>;

const SQL_UNLINK_AUTHORED: Record<AuthoredTable, string> = Object.fromEntries(
  AUTHORED.map((t) => [t, `UPDATE ${t} SET created_by = $2 WHERE created_by = $1`]),
) as Record<AuthoredTable, string>;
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
    const own = TABLES.map(async (table) => {
      const { rows } = await this.pool.query(SQL_EXPORT[table], [userId]);
      return [table, rows] as const;
    });
    const authored = AUTHORED.map(async (table) => {
      const { rows } = await this.pool.query(SQL_EXPORT_AUTHORED[table], [userId]);
      return [`${table}_entered_by_you`, rows] as const;
    });
    return Object.fromEntries(await Promise.all([...own, ...authored]));
  }

  erase(userId: string): Promise<Record<string, number>> {
    return withTransaction(this.pool, async (client) => {
      const deleted: Record<string, number> = {};
      for (const table of TABLES) {
        const { rowCount } = await client.query(SQL_ERASE[table], [userId]);
        deleted[table] = rowCount ?? 0;
      }
      for (const table of AUTHORED) {
        const { rowCount } = await client.query(SQL_UNLINK_AUTHORED[table], [
          userId,
          ERASED_AUTHOR,
        ]);
        deleted[`${table}_unlinked`] = rowCount ?? 0;
      }
      return deleted;
    });
  }
}
