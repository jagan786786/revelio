/**
 * REPOSITORY (Postgres): price reports. A buyer reads only their own (`WHERE user_id = $1`). Staff
 * read all of them, but never who sent one: they answer about an amount, not to a person.
 */
import type { Pool } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import { offerOnShow, shownOffer } from "../../../shared/database/visible-offer.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import {
  PRICE_REPORT_CHANGED,
  type Answer,
  type NewReport,
  type PriceReport,
  type ReportChange,
  type ReportStatus,
  type StaffReport,
} from "../models/price-report.model.js";
import type { PriceReportRepository } from "./price-report.repository.js";

// The quote must be for this car and one buyers have seen, and the saved version the reporter's
// own, for the same car, place, buyer and payment;
// else nothing is stored, and the answer is the same as for a quote that doesn't exist.
const SQL_CREATE = `
  INSERT INTO price_reports
    (user_id, idempotency_key, reference, variant_id, pincode, owner_type, payment_mode, offer_id,
     offer_version, saved_quote_id, saved_version, charge_code, shown_paise, expected_paise, message)
  SELECT $1, $2, $3, v.id, p.pincode, $6::owner_type, $7, o.id, o.version, s.quote_id, s.version,
         $11, $12, $13, $14
    FROM variants v
    JOIN pincodes p ON p.pincode = $5
    LEFT JOIN showroom_offers o ON o.id = $8::bigint AND o.variant_id = v.id
                              AND ${shownOffer("$15")}
    LEFT JOIN saved_quote_versions s
      ON s.quote_id = $9::uuid AND s.version = $10::int AND s.user_id = $1 AND s.deleted_at IS NULL
     AND s.pincode = $5 AND s.owner_type = $6::owner_type AND s.payment_mode = $7
     AND EXISTS (SELECT 1 FROM saved_quotes q WHERE q.id = s.quote_id AND q.variant_id = v.id)
   WHERE v.id = $4
     AND ($8::bigint IS NULL OR o.id IS NOT NULL) AND ($9::uuid IS NULL OR s.quote_id IS NOT NULL)
  ON CONFLICT (user_id, idempotency_key) DO NOTHING
  RETURNING id`;

// Every correction of a wrong quote is a new one that replaces it, so the newest is found from here.
// Only one the buyer would find now: they get a link to it.
const replacement = (hideAfterDays: string) => `
  (WITH RECURSIVE later AS (
     SELECT o.id FROM showroom_offers o WHERE o.replaces_id = r.offer_id
     UNION ALL
     SELECT o.id FROM showroom_offers o JOIN later l ON o.replaces_id = l.id
   ) SELECT max(o.id) FROM later JOIN showroom_offers o USING (id)
      WHERE ${offerOnShow("(now() AT TIME ZONE 'Asia/Kolkata')", hideAfterDays)})`;
const select = (hideAfterDays: string) => `
  SELECT r.id, r.reference, r.variant_id AS "variantId", r.pincode, r.owner_type AS "ownerType",
         r.payment_mode AS "paymentMode", r.offer_id AS "offerId",
         CASE WHEN r.saved_quote_id IS NOT NULL
              THEN jsonb_build_object('quoteId', r.saved_quote_id, 'version', r.saved_version)
         END AS "savedQuote",
         r.charge_code AS "chargeCode", r.shown_paise::float8 AS "shownPaise",
         r.expected_paise::float8 AS "expectedPaise", r.message, r.status, r.answer, r.version,
         r.created_at AS "createdAt", r.status_changed_at AS "statusChangedAt",
         concat_ws(' ', b.name, m.name, v.name) AS "variantName", s.name AS "showroomName",
         ${replacement(hideAfterDays)} AS "replacementOfferId"
    FROM price_reports r
    JOIN variants v ON v.id = r.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
    LEFT JOIN showroom_offers o ON o.id = r.offer_id
    LEFT JOIN showrooms s ON s.id = o.showroom_id
   WHERE r.deleted_at IS NULL`;
const SQL_BY_KEY = `${select("$3")} AND r.user_id = $1 AND r.idempotency_key = $2`;
const SQL_MINE = `${select("$4")} AND r.user_id = $1
     AND ($2::uuid IS NULL OR (r.created_at, r.id) <
          (SELECT a.created_at, a.id FROM price_reports a WHERE a.id = $2 AND a.user_id = $1))
   ORDER BY r.created_at DESC, r.id DESC LIMIT $3`;
const SQL_ALL = `${select("$4")}
     AND ($1::price_report_status IS NULL OR r.status = $1)
     AND ($2::uuid IS NULL OR (r.created_at, r.id) <
          (SELECT a.created_at, a.id FROM price_reports a WHERE a.id = $2))
   ORDER BY r.created_at DESC, r.id DESC LIMIT $3`;

const SQL_ANSWER = `
  UPDATE price_reports
     SET status = $3::price_report_status, answer = coalesce($4, answer), handled_by = $5,
         version = version + 1, status_changed_at = now()
   WHERE id = $1 AND version = $2 AND status IN ('received', 'in_review') AND deleted_at IS NULL
  RETURNING reference`;
const SQL_EXISTS = `SELECT 1 FROM price_reports WHERE id = $1 AND deleted_at IS NULL`;
const SQL_CHANGE = `
  SELECT r.id AS "reportId", r.user_id AS "userId", r.reference, r.status,
         concat_ws(' ', b.name, m.name, v.name) AS "variantName"
    FROM price_reports r
    JOIN variants v ON v.id = r.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE r.id = $1 AND r.deleted_at IS NULL`;

type Row = Omit<StaffReport, "createdAt" | "statusChangedAt"> & {
  createdAt: Date;
  statusChangedAt: Date;
};

export class PostgresPriceReportRepository implements PriceReportRepository {
  constructor(
    private readonly pool: Pool,
    private readonly hideQuotesAfterDays: number,
  ) {}

  create(report: NewReport): Promise<{ report: PriceReport; created: boolean } | null> {
    const { userId, key, subject } = report;
    const offerId = subject.type === "showroom_quote" ? subject.offerId : null;
    const saved = subject.type === "saved_quote" ? subject : null;
    return withOpenAccount(this.pool, userId, async (client) => {
      const { rowCount } = await client.query(SQL_CREATE, [
        ...[userId, key, report.reference, report.variantId, report.pincode, report.ownerType],
        ...[report.paymentMode, offerId, saved?.quoteId, saved?.version],
        ...[report.chargeCode, report.shownPaise, report.expectedPaise, report.message],
        this.hideQuotesAfterDays,
      ]);
      const { rows } = await client.query<Row>(SQL_BY_KEY, [
        ...[userId, key, this.hideQuotesAfterDays],
      ]);
      const row = rows[0];
      return row ? { report: withoutVersion(row), created: rowCount === 1 } : null;
    });
  }

  async listMine(userId: string, after: string | null, limit: number): Promise<PriceReport[]> {
    const { rows } = await this.pool.query<Row>(SQL_MINE, [
      ...[userId, after, limit, this.hideQuotesAfterDays],
    ]);
    return rows.map(withoutVersion);
  }

  async listAll(
    status: ReportStatus | null,
    after: string | null,
    limit: number,
  ): Promise<StaffReport[]> {
    const { rows } = await this.pool.query<Row>(SQL_ALL, [
      ...[status, after, limit, this.hideQuotesAfterDays],
    ]);
    return rows.map((row) => ({
      ...withIsoDates(row),
      savedQuote: null, // the buyer's own paper is none of our business
    }));
  }

  answer({ reportId, expectedVersion, status, answer, by }: Answer) {
    return withOpenAccount(this.pool, by, async (client) => {
      const values = [reportId, expectedVersion, status, answer, by];
      const { rows } = await client.query<{ reference: string }>(SQL_ANSWER, values);
      const changed = rows[0];
      if (!changed) {
        const there = await client.query(SQL_EXISTS, [reportId]);
        return there.rowCount ? "moved" : "not_found";
      }
      await recordActivity(client, {
        by,
        action: `price_report.${status}`,
        entity: "price_report",
        entityId: reportId,
        details: { reference: changed.reference },
      });
      await addToOutbox(client, { kind: PRICE_REPORT_CHANGED, payload: { reportId } });
      return "changed";
    });
  }

  async findChange(reportId: string): Promise<ReportChange | null> {
    const { rows } = await this.pool.query<ReportChange>(SQL_CHANGE, [reportId]);
    return rows[0] ?? null;
  }
}

function withIsoDates(row: Row): StaffReport {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    statusChangedAt: row.statusChangedAt.toISOString(),
  };
}

function withoutVersion(row: Row): PriceReport {
  const { version: _version, ...report } = withIsoDates(row);
  return report;
}
