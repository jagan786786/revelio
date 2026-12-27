/** MODEL: what a buyer paid in the end, told with their consent. Integer paise. */
import type { LineCode } from "../../../shared/domain/charge-lines.js";
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";
import type { IsoDate } from "../../../shared/utils/types.js";

export const PURCHASE_REPORT_STATUSES = ["received", "approved", "rejected"] as const;
export type PurchaseReportStatus = (typeof PURCHASE_REPORT_STATUSES)[number];

/** `cash`: everybody gets it. The others are kept apart from the figures. */
export const PAID_DISCOUNT_KINDS = ["cash", "exchange", "corporate"] as const;
export type PaidDiscount = { kind: (typeof PAID_DISCOUNT_KINDS)[number]; amountPaise: number };
export type PaidLine = { code: LineCode; amountPaise: number };

/** The quote they accepted, always their own: one they saved, or a private offer they chose. */
export type AcceptedQuote =
  | { type: "saved_quote"; quoteId: string; version: number }
  | { type: "private_offer"; requestId: string };

export type PurchaseInput = {
  quote: AcceptedQuote;
  /** Where they bought it. A private offer says so itself. */
  showroomId: string | null;
  lines: PaidLine[];
  discounts: PaidDiscount[];
  boughtOn: IsoDate;
  bookedOn: IsoDate | null;
  deliveredOn: IsoDate | null;
  /** Where the invoice can be seen. Only reviewers read it. */
  evidenceRef: string;
};
export type NewPurchaseReport = PurchaseInput & {
  userId: string;
  key: string;
  inputHash: string;
  paidPaise: number;
};

export type PurchaseReport = {
  id: string;
  quote: AcceptedQuote;
  variantId: string;
  variantName: string;
  showroomName: string;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  lines: PaidLine[];
  discounts: PaidDiscount[];
  paidPaise: number;
  boughtOn: IsoDate;
  bookedOn: IsoDate | null;
  deliveredOn: IsoDate | null;
  status: PurchaseReportStatus;
  /** For the buyer. */
  reason: string | null;
  withdrawnAt: Date | null;
  createdAt: Date;
};
/** For reviewers. Never says whose it is; the evidence may. */
export type ReviewedReport = PurchaseReport & {
  version: number;
  evidenceRef: string | null;
  /** Whose quote it was, as far as we know: for a saved one, what the buyer typed. */
  quotedBy: string | null;
};

export type Decision = {
  reportId: string;
  expectedVersion: number;
  by: string;
} & (
  | {
      decision: "approved";
      reason: string | null;
      /** As on the invoice. */
      invoiceNo: string;
      /** Read on it too: the buyer's own date doesn't decide which invoice it is. */
      invoiceDate: IsoDate;
      /** They saw that the quote was from the showroom on the invoice. */
      quoteConfirmed: boolean;
    }
  | { decision: "rejected"; reason: string }
);

/** "INV / 2026-0412" and "inv/20260412" are the same invoice. */
export const invoiceKey = (invoiceNo: string): string =>
  invoiceNo.toUpperCase().replace(/[^A-Z0-9]/g, "");

export type ShowroomChoice = { id: string; name: string; area: string };
