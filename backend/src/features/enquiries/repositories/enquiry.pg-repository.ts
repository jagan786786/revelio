/**
 * REPOSITORY (Postgres) for enquiries. Parameterised SQL only.
 *
 * Idempotency without a race: INSERT … ON CONFLICT DO NOTHING on UNIQUE (user_id,
 * idempotency_key). If two requests with the same key arrive together (two processes), the
 * second INSERT waits for the first to commit, inserts nothing, and the follow-up SELECT
 * reads the first one's row. Exactly one enquiry, both callers get it.
 */
import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import {
  ENQUIRY_STATUS_CHANGED,
  type AdminEnquiry,
  type Enquiry,
  type EnquiryStatus,
  type EnquiryStatusChange,
  type EnquiryStatusChanged,
  type EnquirySummary,
  type NewEnquiry,
  type StatusChangeResult,
} from "../models/enquiry.model.js";
import type { EnquiryRepository } from "./enquiry.repository.js";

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
                         phone, preferred_contact, message, consented_at)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
  ON CONFLICT (user_id, idempotency_key) DO NOTHING
  RETURNING ${COLUMNS}`;

const SQL_BY_KEY = `SELECT ${COLUMNS} FROM enquiries WHERE user_id = $1 AND idempotency_key = $2`;

type EnquirySummaryRow = EnquiryRow & { showroom_name: string; variant_name: string };
type AdminEnquiryRow = EnquirySummaryRow & {
  user_id: string;
  consented_at: Date | null;
  status_changed_at: Date | null;
};

// Enquiries with the showroom's and car's names: one joined query, no N+1.
const SQL_SUMMARIES = `
  SELECT e.id, e.showroom_id, e.variant_id, e.offer_id, e.buyer_name, e.phone,
         e.preferred_contact, e.message, e.status, e.created_at, e.user_id,
         e.consented_at, e.status_changed_at,
         s.name AS showroom_name,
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
   ORDER BY e.created_at DESC, e.id DESC
   LIMIT $3`;

// One statement: a concurrent change waits for the row lock, then re-checks the status
// against the committed value (READ COMMITTED re-evaluation), so a stale change matches nothing.
const SQL_CHANGE_STATUS = `
  UPDATE enquiries SET status = $2, status_changed_at = now()
   WHERE id = $1 AND status = ANY($3::enquiry_status[]) AND deleted_at IS NULL
  RETURNING id`;

const SQL_STATUS = `SELECT status FROM enquiries WHERE id = $1 AND deleted_at IS NULL`;

const SQL_ONE = `${SQL_SUMMARIES} WHERE e.id = $1 AND e.deleted_at IS NULL`;

const SQL_STATUS_CHANGE = `
  SELECT x.user_id, x.showroom_name, x.variant_name FROM (${SQL_ONE}) x`;

const SQL_OFFER_MATCHES = `
  SELECT 1 FROM showroom_offers WHERE id = $1 AND showroom_id = $2 AND variant_id = $3`;

export class PostgresEnquiryRepository implements EnquiryRepository {
  constructor(private readonly pool: Pool) {}

  async createOnce(enquiry: NewEnquiry): Promise<{ enquiry: Enquiry; created: boolean }> {
    const inserted = await this.pool.query<EnquiryRow>(SQL_INSERT, [
      enquiry.userId,
      enquiry.idempotencyKey,
      enquiry.showroomId,
      enquiry.variantId,
      enquiry.offerId,
      enquiry.buyerName,
      enquiry.phone,
      enquiry.preferredContact,
      enquiry.message,
    ]);
    if (inserted.rows[0]) return { enquiry: toEnquiry(inserted.rows[0]), created: true };

    const existing = await this.pool.query<EnquiryRow>(SQL_BY_KEY, [
      enquiry.userId,
      enquiry.idempotencyKey,
    ]);
    const row = existing.rows[0];
    if (!row) throw new Error("enquiry conflict without an existing row");
    return { enquiry: toEnquiry(row), created: false };
  }

  async listForUser(userId: string, limit: number): Promise<EnquirySummary[]> {
    const { rows } = await this.pool.query<EnquirySummaryRow>(SQL_FOR_USER, [userId, limit]);
    return rows.map(toSummary);
  }

  async listAll(
    status: EnquiryStatus | null,
    after: string | null,
    limit: number,
  ): Promise<AdminEnquiry[]> {
    const { rows } = await this.pool.query<AdminEnquiryRow>(SQL_ALL, [status, after, limit]);
    return rows.map(toAdminEnquiry);
  }

  changeStatus(
    enquiryId: string,
    to: EnquiryStatus,
    from: EnquiryStatus[],
  ): Promise<StatusChangeResult> {
    return withTransaction(this.pool, (client) => this.moveOn(client, enquiryId, to, from));
  }

  private async moveOn(
    client: PoolClient,
    enquiryId: string,
    to: EnquiryStatus,
    from: EnquiryStatus[],
  ): Promise<StatusChangeResult> {
    const changed = await client.query(SQL_CHANGE_STATUS, [enquiryId, to, from]);
    if (changed.rowCount === 0) {
      const { rows } = await client.query<{ status: EnquiryStatus }>(SQL_STATUS, [enquiryId]);
      return rows[0]
        ? { outcome: "not_allowed", current: rows[0].status }
        : { outcome: "not_found" };
    }
    const { rows } = await client.query<AdminEnquiryRow>(SQL_ONE, [enquiryId]);
    const row = rows[0];
    if (!row) throw new Error("the enquiry this transaction just changed is missing");
    const payload: EnquiryStatusChanged = { enquiryId, status: to };
    await addToOutbox(client, { kind: ENQUIRY_STATUS_CHANGED, payload });
    return { outcome: "changed", enquiry: toAdminEnquiry(row), userId: row.user_id };
  }

  async findStatusChange({
    enquiryId,
    status,
  }: EnquiryStatusChanged): Promise<EnquiryStatusChange | null> {
    const { rows } = await this.pool.query<
      Pick<AdminEnquiryRow, "user_id" | "showroom_name" | "variant_name">
    >(SQL_STATUS_CHANGE, [enquiryId]);
    const row = rows[0];
    if (!row) return null;
    return {
      enquiryId,
      status,
      userId: row.user_id,
      showroomName: row.showroom_name,
      variantName: row.variant_name,
    };
  }

  async offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(SQL_OFFER_MATCHES, [offerId, showroomId, variantId]);
    return (rowCount ?? 0) > 0;
  }
}

function toSummary(row: EnquirySummaryRow): EnquirySummary {
  return { ...toEnquiry(row), showroomName: row.showroom_name, variantName: row.variant_name };
}

function toAdminEnquiry(row: AdminEnquiryRow): AdminEnquiry {
  return {
    ...toSummary(row),
    consentedAt: row.consented_at?.toISOString() ?? null,
    statusChangedAt: row.status_changed_at?.toISOString() ?? null,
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
