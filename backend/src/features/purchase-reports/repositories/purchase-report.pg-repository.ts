/**
 * REPOSITORY (Postgres): what buyers paid. A buyer reads and takes back only their own
 * (`WHERE user_id = $1`). Reviewers never get the account it came from.
 */
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import { announceMarketSource, sellerSql } from "../../../shared/domain/market-source.js";
import { invoiceKey } from "../models/purchase-report.model.js";
import type {
  AcceptedQuote,
  Decision,
  NewPurchaseReport,
  PurchaseReport,
  PurchaseReportStatus,
  ReviewedReport,
  ShowroomChoice,
} from "../models/purchase-report.model.js";
import type { PurchaseReportRepository } from "./purchase-report.repository.js";

// The car, the buyer and the place are the quote's own, so they can't differ from it.
const SQL_FROM_SAVED = `
  SELECT q.variant_id AS "variantId", v.pincode, v.owner_type AS "ownerType",
         v.payment_mode AS "paymentMode", s.id AS "showroomId"
    FROM saved_quote_versions v
    JOIN saved_quotes q ON q.id = v.quote_id AND q.deleted_at IS NULL
    JOIN variants x ON x.id = q.variant_id
    JOIN models m ON m.id = x.model_id
    JOIN showrooms s ON s.id = $4 AND s.brand_id = m.brand_id
                    AND s.id = coalesce(v.showroom_id, s.id)
   WHERE v.user_id = $1 AND v.quote_id = $2 AND v.version = $3 AND v.deleted_at IS NULL`;
const SQL_FROM_OFFER = `
  SELECT q.variant_id AS "variantId", q.pincode, q.owner_type AS "ownerType",
         q.payment_mode AS "paymentMode", b.showroom_id AS "showroomId"
    FROM quote_requests q
    JOIN request_branches t ON t.id = q.selected_id
    JOIN dealer_branches b ON b.id = t.branch_id
   WHERE q.user_id = $1 AND q.id = $2 AND q.deleted_at IS NULL`;
const SQL_CREATE = `
  INSERT INTO purchase_reports
    (user_id, idempotency_key, input_hash, saved_quote_id, saved_version, request_id, showroom_id,
     variant_id, pincode, owner_type, payment_mode, lines, discounts, paid_paise, bought_on,
     booked_on, delivered_on, evidence_ref)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
  ON CONFLICT (user_id, idempotency_key) DO NOTHING RETURNING id`;

const SELECT = `
  SELECT r.id, CASE WHEN r.request_id IS NOT NULL
                    THEN jsonb_build_object('type', 'private_offer', 'requestId', r.request_id)
                    ELSE jsonb_build_object('type', 'saved_quote', 'quoteId', r.saved_quote_id,
                                            'version', r.saved_version) END AS quote,
         r.variant_id AS "variantId", concat_ws(' ', b.name, m.name, v.name) AS "variantName",
         s.name AS "showroomName", r.pincode, r.owner_type AS "ownerType",
         r.payment_mode AS "paymentMode", r.lines, r.discounts, r.paid_paise AS "paidPaise",
         r.bought_on AS "boughtOn", r.booked_on AS "bookedOn", r.delivered_on AS "deliveredOn",
         r.status, r.reason, r.withdrawn_at AS "withdrawnAt", r.created_at AS "createdAt"`;
const FROM = `
    FROM purchase_reports r
    JOIN showrooms s ON s.id = r.showroom_id
    JOIN variants v ON v.id = r.variant_id
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE r.deleted_at IS NULL`;
const SQL_BY_KEY = `${SELECT}, r.input_hash AS "inputHash" ${FROM}
     AND r.user_id = $1 AND r.idempotency_key = $2`;
const SQL_MINE = `${SELECT} ${FROM} AND r.user_id = $1
     AND ($2::uuid IS NULL OR (r.created_at, r.id) <
          (SELECT a.created_at, a.id FROM purchase_reports a WHERE a.id = $2 AND a.user_id = $1))
   ORDER BY r.created_at DESC, r.id DESC LIMIT $3`;
const SQL_ALL = `${SELECT}, r.version, r.evidence_ref AS "evidenceRef",
         CASE WHEN r.request_id IS NOT NULL THEN s.name
              ELSE (SELECT coalesce(w.name, v.dealer_name)
                      FROM saved_quote_versions v LEFT JOIN showrooms w ON w.id = v.showroom_id
                     WHERE v.quote_id = r.saved_quote_id AND v.version = r.saved_version)
         END AS "quotedBy" ${FROM}
     AND r.withdrawn_at IS NULL AND ($1::purchase_report_status IS NULL OR r.status = $1)
     AND ($2::uuid IS NULL OR (r.created_at, r.id) <
          (SELECT a.created_at, a.id FROM purchase_reports a WHERE a.id = $2))
   ORDER BY r.created_at DESC, r.id DESC LIMIT $3`;

const SQL_SHOWROOMS = `
  SELECT s.id, s.name, p.locality AS area
    FROM showrooms s
    JOIN pincodes p ON p.pincode = s.pincode
    JOIN models m ON m.brand_id = s.brand_id
    JOIN variants v ON v.model_id = m.id AND v.id = $1
   WHERE s.is_active ORDER BY s.name, s.id`;

const SQL_LOCK_MINE = `
  SELECT withdrawn_at IS NOT NULL AS withdrawn FROM purchase_reports
   WHERE user_id = $1 AND id = $2 AND deleted_at IS NULL FOR UPDATE`;
const SQL_WITHDRAW = `
  UPDATE purchase_reports SET withdrawn_at = now(), evidence_ref = NULL, invoice_key = NULL,
                              version = version + 1
   WHERE id = $1 RETURNING version`;
const SQL_WITHDRAW_ALL = `
  UPDATE purchase_reports SET withdrawn_at = now(), evidence_ref = NULL, invoice_key = NULL,
                              version = version + 1
   WHERE user_id = $1 AND withdrawn_at IS NULL RETURNING id, version`;

const SQL_LOCK = `
  SELECT user_id AS owner, showroom_id AS "showroomId", status, version, withdrawn_at IS NOT NULL AS withdrawn
    FROM purchase_reports WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`;
const SQL_DECIDE = `
  UPDATE purchase_reports
     SET status = $2, reason = $3, reviewed_by = $4, reviewed_at = now(), version = version + 1,
         invoice_key = $5, quote_confirmed = $6, invoice_date = $7, seller_dealer_id = $8
   WHERE id = $1 RETURNING version`;

// Whoever approves the same number at the same time waits, and then finds the first one.
const SQL_LOCK_INVOICE = `SELECT pg_advisory_xact_lock(hashtextextended('invoice:' || $1, 0))`;
/** Invoice numbers start again each April. */
const YEAR = (day: string) => `extract(year FROM ${day} - interval '3 months')`;
// Read once, then used for the comparison and stored: a showroom that changes hands meanwhile can't make
// the two differ.
const SQL_SELLER = `
  SELECT ${sellerSql("x")} AS "sellerId" FROM purchase_reports x WHERE x.id = $1`;
// All showrooms of a dealer number their invoices together.
const SQL_COUNTED_BEFORE = `
  SELECT 1 FROM purchase_reports r
   WHERE r.invoice_key = $1 AND ${YEAR("r.invoice_date")} = ${YEAR("$2::date")} AND r.id <> $3
     AND r.status = 'approved' AND r.withdrawn_at IS NULL AND r.deleted_at IS NULL
     AND (r.showroom_id = $4 OR ${sellerSql("r")} = $5::uuid)
   LIMIT 1`;

const UNIQUE_VIOLATION = "23505";
const INVOICE_ONCE = [
  "purchase_reports_invoice_once_idx",
  "purchase_reports_invoice_once_a_dealer_idx",
];

/** PORT: takes these out of the market figures, on the same transaction (container.ts). */
export type ForgetPurchases = (client: PoolClient, reportIds: string[]) => Promise<void>;
type Purchase = Pick<PurchaseReport, "variantId" | "pincode" | "ownerType" | "paymentMode"> & {
  showroomId: string;
};

export class PostgresPurchaseReportRepository implements PurchaseReportRepository {
  constructor(
    private readonly pool: Pool,
    /** Nobody approves their own purchase. */
    private readonly secondPerson: boolean,
    private readonly forget: ForgetPurchases,
  ) {}

  async create(report: NewPurchaseReport) {
    const { userId, key } = report;
    try {
      return await withOpenAccount(this.pool, userId, async (client) => {
        const purchase = await purchaseOf(client, report);
        const earlier = await findByKey(client, userId, key);
        if (earlier) return { ...earlier, created: false };
        if (!purchase) return "unknown_quote" as const;
        const { quote } = report;
        const saved = quote.type === "saved_quote" ? quote : null;
        const { rowCount } = await client.query(SQL_CREATE, [
          ...[userId, key, report.inputHash, saved?.quoteId, saved?.version],
          ...[quote.type === "private_offer" ? quote.requestId : null, purchase.showroomId],
          ...[purchase.variantId, purchase.pincode, purchase.ownerType, purchase.paymentMode],
          ...[JSON.stringify(report.lines), JSON.stringify(report.discounts), report.paidPaise],
          ...[report.boughtOn, report.bookedOn, report.deliveredOn, report.evidenceRef],
        ]);
        const stored = await findByKey(client, userId, key);
        if (!stored) throw new Error("the purchase that was just stored is missing");
        return { ...stored, created: rowCount === 1 };
      });
    } catch (error) {
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) return "reported" as const;
      throw error;
    }
  }

  async listMine(userId: string, after: string | null, limit: number): Promise<PurchaseReport[]> {
    return (await this.pool.query<PurchaseReport>(SQL_MINE, [userId, after, limit])).rows;
  }

  withdraw(userId: string, reportId: string): Promise<boolean> {
    return withOpenAccount(this.pool, userId, async (client) => {
      const { rows } = await client.query<{ withdrawn: boolean }>(SQL_LOCK_MINE, [
        userId,
        reportId,
      ]);
      if (!rows[0]) return false;
      if (rows[0].withdrawn) return true;
      const version = await versionAfter(client, SQL_WITHDRAW, [reportId]);
      await this.forget(client, [reportId]);
      await announce(client, reportId, version);
      return true;
    });
  }

  async showroomsFor(variantId: string): Promise<ShowroomChoice[]> {
    return (await this.pool.query<ShowroomChoice>(SQL_SHOWROOMS, [variantId])).rows;
  }

  async listAll(status: PurchaseReportStatus | null, after: string | null, limit: number) {
    return (await this.pool.query<ReviewedReport>(SQL_ALL, [status, after, limit])).rows;
  }

  async decide(input: Decision) {
    try {
      return await this.decideOnce(input);
    } catch (error) {
      if (INVOICE_ONCE.includes((error as { constraint?: string }).constraint ?? ""))
        return "invoice_counted";
      throw error;
    }
  }

  private decideOnce(input: Decision) {
    const { reportId, expectedVersion, decision, reason, by } = input;
    return withOpenAccount(this.pool, by, async (client) => {
      type Locked = {
        owner: string;
        showroomId: string;
        status: PurchaseReportStatus;
        version: number;
        withdrawn: boolean;
      };
      const found = (await client.query<Locked>(SQL_LOCK, [reportId])).rows[0];
      if (!found) return "not_found";
      // One that was turned down stays so: the buyer may have sent it again since.
      if (found.withdrawn || found.version !== expectedVersion || found.status === "rejected") {
        return "moved";
      }
      if (this.secondPerson && decision === "approved" && found.owner === by) return "own_entry";
      const invoice =
        input.decision === "approved"
          ? { key: invoiceKey(input.invoiceNo), date: input.invoiceDate }
          : { key: null, date: null };
      let sellerId: string | null = null;
      if (invoice.key !== null) {
        await client.query(SQL_LOCK_INVOICE, [invoice.key]);
        const seller = await client.query<{ sellerId: string | null }>(SQL_SELLER, [reportId]);
        sellerId = seller.rows[0]?.sellerId ?? null;
        const values = [invoice.key, invoice.date, reportId, found.showroomId, sellerId];
        if (((await client.query(SQL_COUNTED_BEFORE, values)).rowCount ?? 0) > 0) {
          return "invoice_counted";
        }
      }
      const version = await versionAfter(client, SQL_DECIDE, [
        ...[reportId, decision, reason, by, invoice.key],
        ...[input.decision === "approved" && input.quoteConfirmed, invoice.date, sellerId],
      ]);
      // Before its invoice is free for another: the two may never count together.
      if (decision === "rejected") await this.forget(client, [reportId]);
      await recordActivity(client, {
        by,
        action: `purchase_report.${decision}`,
        entity: "purchase_report",
        entityId: reportId,
        details: { reason },
      });
      await announce(client, reportId, version);
      return "decided";
    });
  }
}

async function purchaseOf(
  client: PoolClient,
  { userId, quote, showroomId }: NewPurchaseReport,
): Promise<Purchase | null> {
  const [sql, values] = lookup(quote, userId, showroomId);
  return (await client.query<Purchase>(sql, values)).rows[0] ?? null;
}
const lookup = (
  quote: AcceptedQuote,
  userId: string,
  showroomId: string | null,
): [string, unknown[]] =>
  quote.type === "saved_quote"
    ? [SQL_FROM_SAVED, [userId, quote.quoteId, quote.version, showroomId]]
    : [SQL_FROM_OFFER, [userId, quote.requestId]];

async function findByKey(client: PoolClient, userId: string, key: string) {
  const { rows } = await client.query<PurchaseReport & { inputHash: string }>(SQL_BY_KEY, [
    userId,
    key,
  ]);
  if (!rows[0]) return null;
  const { inputHash, ...report } = rows[0];
  return { report, inputHash };
}

async function versionAfter(client: PoolClient, sql: string, values: unknown[]): Promise<number> {
  const version = (await client.query<{ version: number }>(sql, values)).rows[0]?.version;
  if (version === undefined) throw new Error("the purchase this transaction locked is missing");
  return version;
}

const announce = (client: PoolClient, sourceId: string, version: number) =>
  announceMarketSource(client, { sourceType: "purchase_report", sourceId, version });

/** When an account is closed: consent ends with it (the account feature's BeforeErasure port). */
export async function withdrawPurchasesOfClosedAccount(
  client: PoolClient,
  userId: string,
  forget: ForgetPurchases,
): Promise<void> {
  const { rows } = await client.query<{ id: string; version: number }>(SQL_WITHDRAW_ALL, [userId]);
  await forget(
    client,
    rows.map((row) => row.id),
  );
  for (const { id, version } of rows) await announce(client, id, version);
}
