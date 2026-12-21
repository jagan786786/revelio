/**
 * REPOSITORY (Postgres) for enquiries. Parameterised SQL only.
 *
 * Idempotency without a race: INSERT … ON CONFLICT DO NOTHING on UNIQUE (user_id,
 * idempotency_key). If two requests with the same key arrive together (two processes), the
 * second INSERT waits for the first to commit, inserts nothing, and the follow-up SELECT
 * reads the first one's row. Exactly one enquiry, both callers get it.
 */
import type { Pool } from "pg";
import type { Enquiry, EnquirySummary, NewEnquiry } from "../models/enquiry.model.js";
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
                         phone, preferred_contact, message)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
  ON CONFLICT (user_id, idempotency_key) DO NOTHING
  RETURNING ${COLUMNS}`;

const SQL_BY_KEY = `SELECT ${COLUMNS} FROM enquiries WHERE user_id = $1 AND idempotency_key = $2`;

type EnquirySummaryRow = EnquiryRow & { showroom_name: string; variant_name: string };

const SQL_FOR_USER = `
  SELECT e.id, e.showroom_id, e.variant_id, e.offer_id, e.buyer_name, e.phone,
         e.preferred_contact, e.message, e.status, e.created_at,
         s.name AS showroom_name,
         concat_ws(' ', b.name, m.name, v.name) AS variant_name
    FROM enquiries e
    JOIN showrooms s ON s.id = e.showroom_id
    JOIN variants v ON v.id = e.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE e.user_id = $1
   ORDER BY e.created_at DESC
   LIMIT $2`;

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
    return rows.map((row) => ({
      ...toEnquiry(row),
      showroomName: row.showroom_name,
      variantName: row.variant_name,
    }));
  }

  async offerMatches(offerId: number, showroomId: string, variantId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(SQL_OFFER_MATCHES, [offerId, showroomId, variantId]);
    return (rowCount ?? 0) > 0;
  }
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
