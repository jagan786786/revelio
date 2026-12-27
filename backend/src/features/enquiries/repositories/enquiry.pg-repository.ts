/**
 * REPOSITORY (Postgres) for enquiries. Parameterised SQL only.
 *
 * Idempotency without a race: INSERT … ON CONFLICT DO NOTHING on UNIQUE (user_id,
 * idempotency_key). If two requests with the same key arrive together (two processes), the
 * second INSERT waits for the first to commit, inserts nothing, and the follow-up SELECT
 * reads the first one's row. Exactly one enquiry, both callers get it.
 */
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { contactConfirmed } from "../../../shared/database/confirmed-contact.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { shownOffer } from "../../../shared/database/visible-offer.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import {
  ENQUIRY_CREATED,
  ENQUIRY_STATUS_CHANGED,
  type AdminEnquiry,
  type CloseReason,
  type Enquiry,
  type EnquiryCreated,
  type EnquiryDetail,
  type EnquiryEvent,
  type EnquiryNote,
  type EnquiryStatus,
  type EnquiryStatusChange,
  type EnquiryStatusChanged,
  type EnquirySummary,
  type ForwardingOutcome,
  type InboxFilter,
  type NewEnquiry,
  type StatusChangeResult,
  type StatusMove,
} from "../models/enquiry.model.js";
import type { EnquiryRepository, PurchaseAnswered } from "./enquiry.repository.js";

type EnquiryRow = {
  id: string;
  showroom_id: string;
  variant_id: string;
  offer_id: number | null;
  buyer_name: string;
  phone: string;
  preferred_contact: Enquiry["preferredContact"];
  message: string | null;
  status: Enquiry["status"];
  created_at: Date;
};

const COLUMNS = `id, showroom_id, variant_id, offer_id, buyer_name, phone, preferred_contact,
  message, status, created_at`;

const SQL_INSERT = `
  INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, offer_id, buyer_name,
                         phone, preferred_contact, message, branch_id, consented_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
  ON CONFLICT (user_id, idempotency_key) DO NOTHING
  RETURNING ${COLUMNS}`;

// The dealer the buyer's details go to, for good. Held, so that ending or suspending them comes
// before this enquiry or after it. A suspended dealer gets nothing new.
const SQL_RECIPIENT = `
  SELECT b.id FROM dealer_branches b
    JOIN dealers d ON d.id = b.dealer_id AND d.status = 'approved' AND d.deleted_at IS NULL
   WHERE b.showroom_id = $1 AND b.status = 'approved' FOR SHARE OF d, b`;

const SQL_BY_KEY = `SELECT ${COLUMNS} FROM enquiries WHERE user_id = $1 AND idempotency_key = $2`;

type EnquirySummaryRow = EnquiryRow & {
  showroom_name: string;
  variant_name: string;
  sale_reported_at: Date | null;
  purchase_answer: boolean | null;
};
type AdminEnquiryRow = EnquirySummaryRow & {
  user_id: string;
  consented_at: Date | null;
  status_changed_at: Date | null;
  close_reason: CloseReason | null;
  showroom_email_failed: boolean;
  left_to_team: boolean;
  showroom_email_confirmed: boolean;
  showroom_whatsapp_confirmed: boolean;
  showroom_phone: string;
  showroom_whatsapp: string | null;
  showroom_email: string | null;
};

// Enquiries with the showroom's and car's names: one joined query, no N+1.
const SQL_SUMMARIES = `
  SELECT e.id, e.showroom_id, e.variant_id, e.offer_id, e.buyer_name, e.phone,
         e.preferred_contact, e.message, e.status, e.created_at, e.user_id,
         e.consented_at, e.status_changed_at, e.close_reason, e.sale_reported_at, e.purchase_answer,
         e.showroom_email_bounced_at IS NOT NULL AS showroom_email_failed,
         e.left_to_team_at IS NOT NULL AS left_to_team,
         ${contactConfirmed("email", "s")} AS showroom_email_confirmed,
         ${contactConfirmed("whatsapp", "s")} AS showroom_whatsapp_confirmed,
         s.name AS showroom_name, s.phone AS showroom_phone, s.whatsapp AS showroom_whatsapp,
         s.email AS showroom_email,
         concat_ws(' ', b.name, m.name, v.name) AS variant_name
    FROM enquiries e
    JOIN showrooms s ON s.id = e.showroom_id
    JOIN variants v ON v.id = e.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id`;

// Soft delete: every read below sees live rows only (deleted_at IS NULL).
const SQL_FOR_USER = `${SQL_SUMMARIES}
   WHERE e.user_id = $1 AND e.deleted_at IS NULL
   ORDER BY e.created_at DESC
   LIMIT $2`;

// $1 null = every status. $2 = the last enquiry already shown (null = first page). Paging by
// position in the list, not OFFSET: enquiries that arrive meanwhile can't shift a page and
// hide or repeat one. Rows are never removed, so the $2 row is always there to compare with.
const SQL_ALL = `${SQL_SUMMARIES}
   WHERE e.deleted_at IS NULL AND ($1::enquiry_status IS NULL OR e.status = $1)
     AND ($2::uuid IS NULL
          OR (e.created_at, e.id) < (SELECT a.created_at, a.id FROM enquiries a WHERE a.id = $2))
     AND ($4::text IS NULL OR e.showroom_id = $4)
     AND ($5::text IS NULL OR e.buyer_name ILIKE $5 OR e.phone LIKE $6 OR e.id::text LIKE $7)
   ORDER BY e.created_at DESC, e.id DESC
   LIMIT $3`;

// One statement: a concurrent change waits for the row lock, then re-checks the status
// against the committed value (READ COMMITTED re-evaluation), so a stale change matches nothing.
const SQL_CHANGE_STATUS = `
  UPDATE enquiries SET status = $2, status_changed_at = now(), close_reason = $4
   WHERE id = $1 AND status = ANY($3::enquiry_status[]) AND deleted_at IS NULL
  RETURNING status_changed_at`;

// Held until the email is on its way: see forward().
const SQL_HOLD_WAITING = `
  SELECT 1 FROM enquiries e JOIN showrooms s ON s.id = e.showroom_id
   WHERE e.id = $1 AND e.status = 'new' AND e.deleted_at IS NULL
     FOR UPDATE OF e FOR SHARE OF s`;

const SQL_LEAVE_TO_TEAM = `
  UPDATE enquiries SET left_to_team_at = coalesce(left_to_team_at, now()) WHERE id = $1`;

// Once: a repeat matches nothing.
const SQL_NOT_DELIVERED = `
  UPDATE enquiries SET showroom_email_bounced_at = now()
   WHERE id = $1 AND showroom_email_bounced_at IS NULL AND deleted_at IS NULL
  RETURNING id`;

// Only if our email is what passed it on: staff may have done it again by hand since.
const SQL_BACK_TO_NEW = `
  UPDATE enquiries SET status = 'new', status_changed_at = now(), close_reason = NULL
   WHERE id = $1 AND status = 'sent'
     AND (SELECT details->>'via' FROM admin_activity
           WHERE entity_type = 'enquiry' AND entity_id = $1::text AND action = 'enquiry.sent'
           ORDER BY id DESC LIMIT 1) = 'email'
  RETURNING status_changed_at`;

const SQL_PHONE = `SELECT phone FROM enquiries WHERE id = $1 AND deleted_at IS NULL`;

const SQL_STATUS = `SELECT status FROM enquiries WHERE id = $1 AND deleted_at IS NULL`;

const SQL_ONE = `${SQL_SUMMARIES} WHERE e.id = $1 AND e.deleted_at IS NULL`;

// A closed account's notes are deleted with it, and its enquiry isn't found.
const SQL_NOTES = `
  SELECT id, body, created_by AS by, created_at AS at FROM enquiry_notes
   WHERE enquiry_id = $1 AND deleted_at IS NULL ORDER BY id`;

const SQL_EVENTS = `
  SELECT id, action, created_by AS by, created_at AS at, details FROM admin_activity
   WHERE entity_type = 'enquiry' AND entity_id = $1 ORDER BY id`;

// The enquiry is locked against a closing account, so a note can't be added to one just blanked.
const SQL_ADD_NOTE = `
  INSERT INTO enquiry_notes (enquiry_id, body, created_by)
  SELECT id, $2, $3 FROM enquiries WHERE id = $1 AND deleted_at IS NULL FOR SHARE
  RETURNING id, body, created_by AS by, created_at AS at`;

const NOT_DELIVERED_NOTE =
  "The email to the showroom didn't arrive. Pass this on by hand, and check the showroom's address.";

const SQL_STATUS_CHANGE = `
  SELECT x.user_id, x.showroom_name, x.variant_name, x.status_changed_at FROM (${SQL_ONE}) x`;

const SQL_ANSWER_PURCHASE = `
  UPDATE enquiries SET purchase_answer = $3, purchase_answered_at = now()
   WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL AND sale_reported_at IS NOT NULL`;
const SQL_MINE = `SELECT 1 FROM enquiries WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`;

const SQL_OFFER_MATCHES = `
  SELECT 1 FROM showroom_offers o
   WHERE o.id = $1 AND o.showroom_id = $2 AND o.variant_id = $3 AND ${shownOffer("$4")}`;

export class PostgresEnquiryRepository implements EnquiryRepository {
  constructor(
    private readonly pool: Pool,
    /** Buyers don't see a quote collected longer ago than this. */
    private readonly hideQuotesAfterDays = 45,
  ) {}

  /** The enquiry and the event that alerts the team are stored together. */
  createOnce(enquiry: NewEnquiry): Promise<{ enquiry: Enquiry; created: boolean }> {
    return withOpenAccount(this.pool, enquiry.userId, (client) =>
      insertEnquiryOnce(client, enquiry),
    );
  }

  async listForUser(userId: string, limit: number): Promise<EnquirySummary[]> {
    const { rows } = await this.pool.query<EnquirySummaryRow>(SQL_FOR_USER, [userId, limit]);
    return rows.map(toSummary);
  }

  async listAll(filter: InboxFilter, after: string | null, limit: number): Promise<AdminEnquiry[]> {
    const { rows } = await this.pool.query<AdminEnquiryRow>(SQL_ALL, [
      filter.status,
      after,
      limit,
      filter.showroomId,
      ...searchPatterns(filter.search),
    ]);
    return rows.map(toAdminEnquiry);
  }

  async findForAdmin(enquiryId: string): Promise<AdminEnquiry | null> {
    const { rows } = await this.pool.query<AdminEnquiryRow>(SQL_ONE, [enquiryId]);
    return rows[0] ? toAdminEnquiry(rows[0]) : null;
  }

  async findDetail(enquiryId: string): Promise<EnquiryDetail | null> {
    const enquiry = await this.findForAdmin(enquiryId);
    if (!enquiry) return null;
    const [notes, events] = await Promise.all([
      this.pool.query<EnquiryNote>(SQL_NOTES, [enquiryId]),
      this.pool.query<EnquiryEvent>(SQL_EVENTS, [enquiryId]),
    ]);
    return { enquiry, notes: notes.rows, events: events.rows };
  }

  viewPhone(enquiryId: string, by: string): Promise<string | null> {
    return withTransaction(this.pool, async (client) => {
      const { rows } = await client.query<{ phone: string }>(SQL_PHONE, [enquiryId]);
      const phone = rows[0]?.phone;
      if (phone === undefined) return null;
      await recordActivity(client, {
        by,
        action: "enquiry.contact_viewed",
        entity: "enquiry",
        entityId: enquiryId,
      });
      return phone;
    });
  }

  viewForWhatsApp(
    enquiryId: string,
    by: string,
    check: (enquiry: AdminEnquiry) => void,
  ): Promise<AdminEnquiry | null> {
    return withOpenAccount(this.pool, by, async (client) => {
      const { rows } = await client.query<AdminEnquiryRow>(SQL_ONE, [enquiryId]);
      if (!rows[0]) return null;
      const enquiry = toAdminEnquiry(rows[0]);
      check(enquiry);
      await recordActivity(client, {
        by,
        action: "enquiry.contact_viewed",
        entity: "enquiry",
        entityId: enquiryId,
        // The showroom's number, not the buyer's: where these details were meant to go.
        details: { via: "whatsapp", to: enquiry.showroomContact.whatsapp },
      });
      return enquiry;
    });
  }

  addNote(enquiryId: string, body: string, by: string): Promise<EnquiryNote | null> {
    return withOpenAccount(this.pool, by, async (client) => {
      const { rows } = await client.query<EnquiryNote>(SQL_ADD_NOTE, [enquiryId, body, by]);
      return rows[0] ?? null;
    });
  }

  changeStatus(enquiryId: string, move: StatusMove): Promise<StatusChangeResult> {
    return withTransaction(this.pool, (client) => moveEnquiryOn(client, enquiryId, move));
  }

  forward(
    enquiryId: string,
    by: string,
    send: (enquiry: AdminEnquiry) => Promise<ForwardingOutcome>,
  ): Promise<{ enquiry: AdminEnquiry; outcome: ForwardingOutcome } | null> {
    return withTransaction(this.pool, async (client) => {
      const held = await client.query(SQL_HOLD_WAITING, [enquiryId]);
      if (held.rowCount === 0) return null;
      const { rows } = await client.query<AdminEnquiryRow>(SQL_ONE, [enquiryId]);
      if (!rows[0]) return null;
      const enquiry = toAdminEnquiry(rows[0]);
      const outcome = await send(enquiry);
      if (outcome === "sent") {
        const move = { to: "sent", from: ["new"], closeReason: null, by, via: "email" } as const;
        await moveEnquiryOn(client, enquiryId, { ...move, from: [...move.from] });
      }
      if (outcome === "not_tried") await client.query(SQL_LEAVE_TO_TEAM, [enquiryId]);
      if (outcome === "not_delivered") await noteNotDelivered(client, enquiryId, by);
      return { enquiry, outcome };
    });
  }

  recordBounce(enquiryId: string, by: string): Promise<void> {
    return withTransaction(this.pool, async (client) => {
      if (!(await noteNotDelivered(client, enquiryId, by))) return;
      const back = await client.query<{ status_changed_at: Date }>(SQL_BACK_TO_NEW, [enquiryId]);
      const changedAt = back.rows[0]?.status_changed_at.toISOString();
      if (changedAt === undefined) return;
      // The buyer was told that the showroom has it: that has to be put right.
      const change = { enquiryId, status: "new", changedAt } satisfies EnquiryStatusChanged;
      await addToOutbox(client, { kind: ENQUIRY_STATUS_CHANGED, payload: change });
      // And the team has it to do, like a new one, except that it isn't emailed again.
      const payload: EnquiryCreated = { enquiryId };
      await addToOutbox(client, { kind: ENQUIRY_CREATED, payload });
    });
  }

  async findStatusChange({
    enquiryId,
    status,
    changedAt,
  }: EnquiryStatusChanged): Promise<EnquiryStatusChange | null> {
    const { rows } = await this.pool.query<
      Pick<AdminEnquiryRow, "user_id" | "showroom_name" | "variant_name" | "status_changed_at">
    >(SQL_STATUS_CHANGE, [enquiryId]);
    const row = rows[0];
    // Moved on since (a retry can arrive after a later change): that change tells the buyer.
    if (!row || (changedAt && row.status_changed_at?.toISOString() !== changedAt)) return null;
    return {
      enquiryId,
      status,
      changedAt,
      userId: row.user_id,
      showroomName: row.showroom_name,
      variantName: row.variant_name,
    };
  }

  answerPurchase(enquiryId: string, userId: string, bought: boolean): Promise<PurchaseAnswered> {
    return withOpenAccount(this.pool, userId, async (client) => {
      const answered = await client.query(SQL_ANSWER_PURCHASE, [enquiryId, userId, bought]);
      if (answered.rowCount === 1) return "answered";
      const mine = await client.query(SQL_MINE, [enquiryId, userId]);
      return mine.rowCount === 0 ? "not_found" : "not_asked";
    });
  }

  async offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean> {
    const values = [offerId, showroomId, variantId, this.hideQuotesAfterDays];
    const { rowCount } = await this.pool.query(SQL_OFFER_MATCHES, values);
    return (rowCount ?? 0) > 0;
  }
}

/** Once per key, with the event that alerts whoever handles it, on the caller's transaction. */
export async function insertEnquiryOnce(
  client: PoolClient,
  enquiry: NewEnquiry,
): Promise<{ enquiry: Enquiry; created: boolean }> {
  const recipient = await client.query<{ id: string }>(SQL_RECIPIENT, [enquiry.showroomId]);
  const inserted = await client.query<EnquiryRow>(SQL_INSERT, [
    enquiry.userId,
    enquiry.idempotencyKey,
    enquiry.showroomId,
    enquiry.variantId,
    enquiry.offerId,
    enquiry.buyerName,
    enquiry.phone,
    enquiry.preferredContact,
    enquiry.message,
    recipient.rows[0]?.id ?? null,
  ]);
  if (inserted.rows[0]) {
    const stored = toEnquiry(inserted.rows[0]);
    const payload: EnquiryCreated = { enquiryId: stored.id };
    await addToOutbox(client, { kind: ENQUIRY_CREATED, payload });
    return { enquiry: stored, created: true };
  }

  const existing = await client.query<EnquiryRow>(SQL_BY_KEY, [
    enquiry.userId,
    enquiry.idempotencyKey,
  ]);
  const row = existing.rows[0];
  if (!row) throw new Error("enquiry conflict without an existing row");
  return { enquiry: toEnquiry(row), created: false };
}

/** Moves an enquiry on, tells the buyer and writes it down, on the caller's transaction. */
export async function moveEnquiryOn(
  client: PoolClient,
  enquiryId: string,
  { to, from, closeReason, by, via }: StatusMove,
): Promise<StatusChangeResult> {
  const changed = await client.query<{ status_changed_at: Date }>(SQL_CHANGE_STATUS, [
    enquiryId,
    to,
    from,
    closeReason,
  ]);
  const changedAt = changed.rows[0]?.status_changed_at.toISOString();
  if (changedAt === undefined) {
    const { rows } = await client.query<{ status: EnquiryStatus }>(SQL_STATUS, [enquiryId]);
    return rows[0] ? { outcome: "not_allowed", current: rows[0].status } : { outcome: "not_found" };
  }
  const { rows } = await client.query<AdminEnquiryRow>(SQL_ONE, [enquiryId]);
  const row = rows[0];
  if (!row) throw new Error("the enquiry this transaction just changed is missing");
  const payload = { enquiryId, status: to, changedAt } satisfies EnquiryStatusChanged;
  await addToOutbox(client, { kind: ENQUIRY_STATUS_CHANGED, payload });
  await recordActivity(client, {
    by,
    action: to === "new" ? "enquiry.reopened" : `enquiry.${to}`,
    entity: "enquiry",
    entityId: enquiryId,
    details: { ...(closeReason && { reason: closeReason }), ...(via && { via }) },
  });
  return { outcome: "changed", enquiry: toAdminEnquiry(row), userId: row.user_id };
}

/** Marks it and leaves the team a note, together and once. False when that was done before. */
async function noteNotDelivered(
  client: PoolClient,
  enquiryId: string,
  by: string,
): Promise<boolean> {
  const marked = await client.query(SQL_NOT_DELIVERED, [enquiryId]);
  if (marked.rowCount === 0) return false;
  await client.query(SQL_ADD_NOTE, [enquiryId, NOT_DELIVERED_NOTE, by]);
  await recordActivity(client, {
    by,
    action: "enquiry.email_failed",
    entity: "enquiry",
    entityId: enquiryId,
  });
  return true;
}

/** [name, phone, reference] patterns; a part that can't match anything becomes "never". */
function searchPatterns(search: string | null): [string | null, string | null, string | null] {
  if (search === null) return [null, null, null];
  const NEVER = "";
  // % and _ are wildcards in LIKE: escape them so they match themselves.
  const name = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
  const digits = search.replace(/\D/g, "");
  const isReference = /^[0-9a-f-]{4,36}$/i.test(search);
  return [
    name,
    digits.length >= 4 ? `%${digits.slice(-10)}%` : NEVER,
    isReference ? `${search.toLowerCase()}%` : NEVER,
  ];
}

function toSummary(row: EnquirySummaryRow): EnquirySummary {
  return {
    ...toEnquiry(row),
    showroomName: row.showroom_name,
    variantName: row.variant_name,
    saleReportedAt: row.sale_reported_at?.toISOString() ?? null,
    purchaseAnswer: row.purchase_answer,
  };
}

function toAdminEnquiry(row: AdminEnquiryRow): AdminEnquiry {
  return {
    ...toSummary(row),
    consentedAt: row.consented_at?.toISOString() ?? null,
    statusChangedAt: row.status_changed_at?.toISOString() ?? null,
    closeReason: row.close_reason,
    leftToTeam: row.left_to_team,
    showroomEmailFailed: row.showroom_email_failed,
    showroomContact: {
      phone: row.showroom_phone,
      whatsapp: row.showroom_whatsapp,
      email: row.showroom_email,
      emailConfirmed: row.showroom_email_confirmed,
      whatsappConfirmed: row.showroom_whatsapp_confirmed,
    },
  };
}

function toEnquiry(row: EnquiryRow): Enquiry {
  return {
    id: row.id,
    showroomId: row.showroom_id,
    variantId: row.variant_id,
    offerId: row.offer_id,
    buyerName: row.buyer_name,
    phone: row.phone,
    preferredContact: row.preferred_contact,
    message: row.message,
    status: row.status,
    createdAt: row.created_at.toISOString(),
  };
}
