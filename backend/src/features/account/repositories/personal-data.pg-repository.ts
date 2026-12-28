/**
 * REPOSITORY (Postgres): every table that holds personal data, in ONE place, so access and
 * closing an account can't miss one. An integration test fails if a table with a `user_id`
 * or `created_by` column is added without being listed here, or without a `deleted_at`.
 *
 * Nothing is ever removed (soft delete):
 * - PERSONAL_DATA_TABLES: rows that belong to the person (`user_id`). Closing the account
 *   sets `deleted_at` on each and blanks the columns that identify them (`blank`), also in rows
 *   that were deleted before (a saved quote they removed, a branch they left).
 * - AUTHORED_TABLES: shared reference data an admin entered (`created_by`): prices and
 *   showroom quotes buyers rely on. The record stays; the link to the person goes
 *   (`created_by` → 'erased'). The export lists what they entered.
 *
 * Closing runs in one transaction: all of it happens, or none does. Running it again
 * changes nothing (only rows that are live or still name them are touched).
 */
import type { Pool, PoolClient } from "pg";
import { retryDeadlock } from "../../../shared/database/retry-deadlock.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { ClosedAccounts } from "../../../shared/security/access-control.js";
import type { PersonalDataStore } from "../models/personal-data.model.js";

type PersonalTable = {
  /** Columns the person gets in their export (internal keys left out). */
  columns: string;
  /** Columns that identify the person, set to NULL when the account is closed. */
  blank: readonly string[];
};

/** Table and column names are fixed text, never input; the user id is always a parameter. */
export const PERSONAL_DATA_TABLES = Object.freeze({
  accounts: { columns: `created_at`, blank: [] },
  enquiries: {
    columns: `id, showroom_id, variant_id, offer_id, buyer_name, phone, preferred_contact,
              message, status, consented_at, status_changed_at, created_at`,
    blank: ["buyer_name", "phone", "message"],
  },
  price_checks: {
    columns: `variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise,
              checked_at`,
    blank: [],
  },
  saved_quotes: {
    columns: `id, name, variant_id, current_version, created_at, updated_at`,
    blank: ["name"],
  },
  saved_quote_versions: {
    columns: `quote_id, version, pincode, owner_type, payment_mode, dealer_name, showroom_id,
              quoted_on, expires_on, lines, discounts, payable_paise, audit, created_at`,
    blank: ["dealer_name"],
  },
  price_reports: {
    columns: `reference, variant_id, pincode, owner_type, payment_mode, offer_id, saved_quote_id,
              saved_version, charge_code, shown_paise, expected_paise, message, status, answer,
              created_at, status_changed_at`,
    blank: ["message"],
  },
  purchase_reports: {
    columns: `id, saved_quote_id, saved_version, request_id, showroom_id, variant_id, pincode,
              owner_type, payment_mode, lines, discounts, paid_paise, bought_on, booked_on,
              delivered_on, evidence_ref, invoice_key, invoice_date, consented_at, status, reason, withdrawn_at, created_at`,
    blank: ["evidence_ref", "invoice_key"],
  },
  wishlist_items: {
    columns: `variant_id, pincode, owner_type, payment_mode, price_alerts, created_at`,
    blank: [],
  },
  dealers: {
    columns: `id, business_name, gstin, contact_name, contact_phone, evidence_ref, status, reason,
              created_at`,
    blank: ["business_name", "gstin", "contact_name", "contact_phone", "evidence_ref"],
  },
  dealer_memberships: {
    columns: `id, dealer_id, branch_id, role, display_name, created_at`,
    blank: ["display_name"],
  },
  quote_requests: {
    columns: `id, variant_id, pincode, owner_type, payment_mode, has_exchange, deadline, created_at,
              cancelled_at, selected_version, consented_at, enquiry_id`,
    blank: [],
  },
  test_drives: {
    columns: `id, slot_id, buyer_name, phone, consented_at, status, reason, created_at, updated_at`,
    blank: ["buyer_name", "phone"],
  },
  notifications: { columns: `id, kind, title, body, link, read_at, created_at`, blank: [] },
  notification_preferences: {
    columns: `price_drops, enquiry_updates, weekly_digest, whatsapp_tips, updated_at`,
    blank: [],
  },
} as const satisfies Record<string, PersonalTable>);

/** Table → the columns exported for records the person entered as an admin. */
export const AUTHORED_TABLES = Object.freeze({
  ex_showroom_prices: `id, variant_id, state_code, amount_paise, lower(valid_during) AS valid_from,
                       source, created_at`,
  showroom_offers: `id, showroom_id, variant_id, owner_type, lower(valid_during) AS valid_from, source,
                    collected_on, created_at`,
  enquiry_notes: `id, enquiry_id, created_at`,
  showroom_email_checks: `id, showroom_id, created_at, confirmed_at`,
  showroom_whatsapp_checks: `id, showroom_id, confirmed_how, created_at, confirmed_at`,
  showroom_contact_entries: `id, showroom_id, channel, created_at`,
  dealer_branches: `id, showroom_id, status, created_at`,
  dealer_invitations: `id, branch_id, role, created_at`,
  demo_cars: `id, branch_id, variant_id, label, created_at`,
  test_drive_slots: `id, branch_id, starts_at, created_at`,
  car_details: `variant_id, source, updated_at`,
  car_photos: `id, model_id, view, part, author, licence, source_url, permission, created_at, removed_at`,
  admin_activity: `id, action, entity_type, entity_id, details, created_at`,
} as const);

// Staff notes are about the buyer of the enquiry, not about their author: they are exported and
// blanked with the buyer's account. (The author's own export lists them without the text.)
const SQL_EXPORT_NOTES_ABOUT = `
  SELECT n.enquiry_id, n.body, n.created_at FROM enquiry_notes n
    JOIN enquiries e ON e.id = n.enquiry_id
   WHERE e.user_id = $1 AND n.deleted_at IS NULL`;
const SQL_BLANK_NOTES_ABOUT = `
  UPDATE enquiry_notes n SET deleted_at = now(), body = NULL
    FROM enquiries e
   WHERE e.id = n.enquiry_id AND e.user_id = $1 AND n.deleted_at IS NULL`;

// A dealer's papers, and the people they invited who never came. Before the link to them goes.
const SQL_BLANK_BRANCH_PAPERS = `
  UPDATE dealer_branches SET evidence_ref = NULL
   WHERE created_by = $1 AND evidence_ref IS NOT NULL`;
const SQL_BLANK_INVITED = `
  UPDATE dealer_invitations SET display_name = NULL, withdrawn_at = coalesce(withdrawn_at, now())
   WHERE created_by = $1 AND accepted_at IS NULL`;

// The activity log also names people whose role was changed.
const SQL_UNLINK_TEAM_MEMBER = `
  UPDATE admin_activity SET entity_id = $2 WHERE entity_type = 'team_member' AND entity_id = $1`;

/**
 * Reviews an admin made: the decision stays with the quote or rule, the person's id goes. Table →
 * the column that names them, and what they get in their export (never the evidence itself).
 */
export const REVIEWED_TABLES = Object.freeze({
  offer_reviews: { by: "reviewer_id", columns: `id, offer_id, decision, reason, reviewed_at` },
  price_reports: { by: "handled_by", columns: `reference, status, answer, status_changed_at` },
  inventory: { by: "counted_by", columns: `branch_id, variant_id, available, confirmed_at` },
  response_versions: {
    by: "quoted_by",
    columns: `request_branch_id, version, payable_paise, created_at`,
  },
  purchase_reports: { by: "reviewed_by", columns: `id, status, reason, reviewed_at` },
  market_reviews: { by: "decided_by", columns: `id, status, reason, decided_at` },
  tax_rules: { by: "reviewed_by", columns: `id, component, issuing_authority, reviewed_at` },
} as const);

/** What `created_by` becomes once the person's account is closed. */
export const ERASED_AUTHOR = "erased";

type Table = keyof typeof PERSONAL_DATA_TABLES;
const TABLES = Object.keys(PERSONAL_DATA_TABLES) as Table[];
type AuthoredTable = keyof typeof AUTHORED_TABLES;
const AUTHORED = Object.keys(AUTHORED_TABLES) as AuthoredTable[];

const sqlFor = <T extends string>(tables: readonly T[], build: (table: T) => string) =>
  Object.fromEntries(tables.map((table) => [table, build(table)])) as Record<T, string>;

const SQL_EXPORT = sqlFor(
  TABLES,
  (t) =>
    `SELECT ${PERSONAL_DATA_TABLES[t].columns} FROM ${t} WHERE user_id = $1 AND deleted_at IS NULL`,
);

// Still to do for this person: live, or deleted earlier with something in it that names them.
const notErased = (t: Table) =>
  ["deleted_at", ...PERSONAL_DATA_TABLES[t].blank]
    .map((column) => (column === "deleted_at" ? "x.deleted_at IS NULL" : `x.${column} IS NOT NULL`))
    .join(" OR ");

// Soft delete + blank the identifying columns. A row deleted earlier keeps its date.
const SQL_SOFT_DELETE = sqlFor(TABLES, (t) => {
  const blank: readonly string[] = PERSONAL_DATA_TABLES[t].blank;
  const blanks = blank.map((column) => `, ${column} = NULL`).join("");
  return `UPDATE ${t} x SET deleted_at = coalesce(x.deleted_at, now())${blanks}
           WHERE x.user_id = $1 AND (${notErased(t)})`;
});

// Marks the account closed (creating its row if this is the first we've stored about it).
const SQL_CLOSE_ACCOUNT = `
  INSERT INTO accounts (user_id, deleted_at) VALUES ($1, now())
  ON CONFLICT (user_id) DO UPDATE SET deleted_at = coalesce(accounts.deleted_at, now())`;

const SQL_IS_CLOSED = `SELECT 1 FROM accounts WHERE user_id = $1 AND deleted_at IS NOT NULL`;

const SQL_EXPORT_AUTHORED = sqlFor(
  AUTHORED,
  (t) => `SELECT ${AUTHORED_TABLES[t]} FROM ${t} WHERE created_by = $1`,
);

const SQL_UNLINK_AUTHORED = sqlFor(
  AUTHORED,
  (t) => `UPDATE ${t} SET created_by = $2 WHERE created_by = $1`,
);

type ReviewedTable = keyof typeof REVIEWED_TABLES;
const REVIEWED = Object.keys(REVIEWED_TABLES) as ReviewedTable[];
const SQL_EXPORT_REVIEWED = sqlFor(REVIEWED, (t) => {
  const { by, columns } = REVIEWED_TABLES[t];
  return `SELECT ${columns} FROM ${t} WHERE ${by} = $1`;
});
const SQL_UNLINK_REVIEWED = sqlFor(REVIEWED, (t) => {
  const { by } = REVIEWED_TABLES[t];
  return `UPDATE ${t} SET ${by} = $2 WHERE ${by} = $1`;
});

// Closed accounts that something still names. Only an API older than a table leaves that behind: it
// doesn't know the table when it closes the account (two versions run side by side in a release).
const SQL_NOT_SWEPT = `
  SELECT a.user_id FROM accounts a WHERE a.deleted_at IS NOT NULL AND (${[
    ...TABLES.map(
      (t) => `EXISTS (SELECT 1 FROM ${t} x WHERE x.user_id = a.user_id AND (${notErased(t)}))`,
    ),
    ...AUTHORED.map((t) => `EXISTS (SELECT 1 FROM ${t} x WHERE x.created_by = a.user_id)`),
    ...REVIEWED.map(
      (t) => `EXISTS (SELECT 1 FROM ${t} x WHERE x.${REVIEWED_TABLES[t].by} = a.user_id)`,
    ),
  ].join(" OR ")})`;

// Every table is read as it was at one moment, even if the person is using the app meanwhile.
const SQL_SNAPSHOT = `SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`;

/** PORT: what other people have to hear about before somebody's rows are blanked (container.ts). */
export type BeforeErasure = (client: PoolClient, userId: string) => Promise<void>;

export class PostgresPersonalDataStore implements PersonalDataStore, ClosedAccounts {
  constructor(
    private readonly pool: Pool,
    private readonly beforeErasure: BeforeErasure = () => Promise.resolve(),
  ) {}

  /** For access control: a closed account's sign-in tokens are refused. One PK lookup. */
  async isClosed(userId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(SQL_IS_CLOSED, [userId]);
    return (rowCount ?? 0) > 0;
  }

  /**
   * One table after another on ONE connection. An export is rare and can take a moment
   * longer; reading the tables in parallel would take most of the pool from everyone else.
   */
  export(userId: string): Promise<Record<string, unknown[]>> {
    return withTransaction(this.pool, async (client) => {
      await client.query(SQL_SNAPSHOT);
      const read = async (sql: string): Promise<unknown[]> =>
        (await client.query<Record<string, unknown>>(sql, [userId])).rows;

      const records: Record<string, unknown[]> = {};
      for (const table of TABLES) records[table] = await read(SQL_EXPORT[table]);
      for (const table of AUTHORED) {
        records[`${table}_entered_by_you`] = await read(SQL_EXPORT_AUTHORED[table]);
      }
      for (const table of REVIEWED) {
        records[`${table}_reviewed_by_you`] = await read(SQL_EXPORT_REVIEWED[table]);
      }
      records.notes_about_your_enquiries = await read(SQL_EXPORT_NOTES_ABOUT);
      return records;
    });
  }

  /** Finishes closed accounts that an older API couldn't sweep completely. How many there were. */
  async finishClosedAccounts(): Promise<number> {
    const { rows } = await this.pool.query<{ user_id: string }>(SQL_NOT_SWEPT);
    for (const { user_id } of rows) await this.softDelete(user_id);
    return rows.length;
  }

  softDelete(userId: string): Promise<Record<string, number>> {
    // It locks more than anything else does. Ended for a deadlock, it is simply done again.
    return retryDeadlock(() =>
      withTransaction(this.pool, async (client) => {
        // First: from here on, writes for this person wait, and then find the account closed
        // (see withOpenAccount). Closing it last would let one slip in behind the sweep.
        await client.query(SQL_CLOSE_ACCOUNT, [userId]);
        await this.beforeErasure(client, userId);
        const changed: Record<string, number> = {};
        await client.query(SQL_BLANK_BRANCH_PAPERS, [userId]);
        await client.query(SQL_BLANK_INVITED, [userId]);
        for (const table of TABLES) {
          const { rowCount } = await client.query(SQL_SOFT_DELETE[table], [userId]);
          changed[table] = rowCount ?? 0;
        }
        for (const table of AUTHORED) {
          const { rowCount } = await client.query(SQL_UNLINK_AUTHORED[table], [
            userId,
            ERASED_AUTHOR,
          ]);
          changed[`${table}_unlinked`] = rowCount ?? 0;
        }
        for (const table of REVIEWED) {
          await client.query(SQL_UNLINK_REVIEWED[table], [userId, ERASED_AUTHOR]);
        }
        await client.query(SQL_UNLINK_TEAM_MEMBER, [userId, ERASED_AUTHOR]);
        const notes = await client.query(SQL_BLANK_NOTES_ABOUT, [userId]);
        changed.notes_about_your_enquiries = notes.rowCount ?? 0;
        return changed;
      }),
    );
  }
}
