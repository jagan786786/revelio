/**
 * A purchase as the market figures see it (their MarketSource port, wired in container.ts): the
 * amounts, the dates and the quote it came from. Never who bought it, or where the invoice is.
 */
import type { Benefit, BenefitKind, Charge } from "../../../shared/domain/benefits.js";
import type { MarketRecord, MarketSource } from "../../../shared/domain/market-source.js";
import { paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type { PaidDiscount, PurchaseReportStatus } from "../models/purchase-report.model.js";

// Of a private offer: its charges and benefits. Of a saved quote: its lines and discounts.
const SQL_READ = `
  SELECT x.version, x.status, x.withdrawn_at IS NOT NULL OR x.deleted_at IS NOT NULL AS withdrawn,
         x.user_id AS "enteredBy", p.rto_code AS "rtoCode", x.showroom_id AS "showroomId",
         x.variant_id AS "variantId", x.owner_type AS "ownerType", x.payment_mode AS "paymentMode",
         x.pincode, coalesce(x.invoice_date, x.bought_on) AS "observedOn", x.lines, x.discounts,
         x.delivered_on - x.booked_on AS "deliveryDays",
         coalesce(v.lines, a.charges) AS "quoteLines", v.discounts AS "quoteDiscounts",
         a.benefits AS "quoteBenefits",
         coalesce(v.quoted_on, (a.created_at AT TIME ZONE 'Asia/Kolkata')::date) AS "quotedOn",
         x.request_id IS NOT NULL OR x.quote_confirmed AS confirmed,
         (SELECT c.dealer_id FROM request_branches t JOIN dealer_branches c ON c.id = t.branch_id
           WHERE t.id = q.selected_id) AS "dealerId"
    FROM purchase_reports x
    JOIN showrooms s ON s.id = x.showroom_id
    JOIN pincodes p ON p.pincode = s.pincode
    LEFT JOIN saved_quote_versions v ON v.quote_id = x.saved_quote_id AND v.version = x.saved_version
    LEFT JOIN quote_requests q ON q.id = x.request_id
    LEFT JOIN response_versions a
      ON a.request_branch_id = q.selected_id AND a.version = q.selected_version
   WHERE x.id = $1::uuid`;
const SQL_LIST = `
  SELECT id::text AS id FROM purchase_reports
   WHERE reviewed_at IS NOT NULL AND ($1::uuid IS NULL OR id > $1) ORDER BY purchase_reports.id LIMIT $2`;

type Line = { code: string; amountPaise: number };
type Row = Pick<
  MarketRecord,
  | "version"
  | "enteredBy"
  | "rtoCode"
  | "dealerId"
  | "showroomId"
  | "variantId"
  | "ownerType"
  | "paymentMode"
  | "pincode"
  | "observedOn"
  | "deliveryDays"
> & {
  status: PurchaseReportStatus;
  withdrawn: boolean;
  lines: Line[];
  discounts: PaidDiscount[];
  quoteLines: Line[] | null;
  quoteDiscounts: PaidDiscount[] | null;
  quoteBenefits: (Omit<Benefit, "value"> & { valuePaise: number })[] | null;
  quotedOn: IsoDate | null;
  confirmed: boolean;
};

const KIND: Readonly<Record<PaidDiscount["kind"], BenefitKind>> = {
  cash: "cash_discount",
  exchange: "exchange_bonus",
  corporate: "corporate_discount",
};
const toCharges = (lines: readonly Line[]): Charge[] =>
  lines.map(({ code, amountPaise }) => ({ code, amount: paise(amountPaise) }));
/** Only cash is for everyone; the others keep a condition, so they never lower the figure. */
const toBenefits = (discounts: readonly PaidDiscount[]): Benefit[] =>
  discounts.map(({ kind, amountPaise }) => ({
    ...{ kind: KIND[kind], description: kind, value: paise(amountPaise) },
    conditions: kind === "cash" ? null : "for some buyers",
  }));
const STATUS = { received: "unreviewed", approved: "approved", rejected: "rejected" } as const;

export const purchaseMarketSource: MarketSource = {
  read: async (db, sourceId): Promise<MarketRecord | null> => {
    const row = (await db.query<Row>(SQL_READ, [sourceId])).rows[0];
    if (!row) return null;
    const { status, withdrawn, lines, discounts, quotedOn, ...purchase } = row;
    const { quoteLines, quoteDiscounts, quoteBenefits, confirmed, ...facts } = purchase;
    return {
      ...facts,
      ...{ sourceType: "purchase_report", sourceId, pricedOn: facts.observedOn },
      status: withdrawn ? "withdrawn" : STATUS[status],
      charges: toCharges(lines),
      benefits: toBenefits(discounts),
      ...{ waitingDays: null, insurance: null, replacesId: null },
      quote:
        quoteLines && quotedOn
          ? {
              charges: toCharges(quoteLines),
              benefits: quoteBenefits
                ? quoteBenefits.map(({ valuePaise, ...one }) => ({
                    ...one,
                    value: paise(valuePaise),
                  }))
                : toBenefits(quoteDiscounts ?? []),
              quotedOn,
              confirmed,
            }
          : null,
    };
  },
  list: async (db, after, limit) =>
    (await db.query<{ id: string }>(SQL_LIST, [after, limit])).rows.map((row) => row.id),
};
