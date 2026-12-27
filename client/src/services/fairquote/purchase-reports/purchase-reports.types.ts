import type { OfferChargeCode } from "../admin/admin.types";
import type { FairPriceInput } from "../pricing/pricing.types";
import type { DiscountKind } from "../saved-quotes/saved-quotes.types";

/** The buyer's own quote that the purchase came from. */
export type AcceptedQuote =
  | { type: "saved_quote"; quoteId: string; version: number }
  | { type: "private_offer"; requestId: string };

/** What a buyer paid. Rupees. */
export type NewPurchaseReport = {
  quote: AcceptedQuote;
  /** Null for a private offer: it says itself which showroom. */
  showroomId: string | null;
  lines: { code: OfferChargeCode; amount: number }[];
  discounts: { kind: DiscountKind; amount: number }[];
  boughtOn: string;
  bookedOn: string | null;
  deliveredOn: string | null;
  evidenceRef: string;
};

export const PURCHASE_REPORT_STATUSES = ["received", "approved", "rejected"] as const;
export type PurchaseReportStatus = (typeof PURCHASE_REPORT_STATUSES)[number];

export type PurchaseReport = FairPriceInput &
  Omit<NewPurchaseReport, "showroomId" | "evidenceRef"> & {
    id: string;
    variantName: string;
    showroomName: string;
    /** Every charge less the cash discount: what compares with a quote. */
    paid: number;
    status: PurchaseReportStatus;
    reason: string | null;
    withdrawnAt: string | null;
    createdAt: string;
  };
export type PurchaseReportsPage = { reports: PurchaseReport[]; nextAfter: string | null };
/** For reviewers: with the evidence, without who sent it. */
export type ReviewedPurchase = PurchaseReport & {
  version: number;
  evidenceRef: string | null;
  /** For a saved quote: the dealer the buyer typed. */
  quotedBy: string | null;
};
export type PurchaseDecision =
  | {
      decision: "approved";
      expectedVersion: number;
      /** As on the invoice: one invoice counts once. */
      invoiceNo: string;
      /** Read on the invoice, not taken from what the buyer said. */
      invoiceDate: string;
      /** The quote is from the showroom on the invoice. Without it, it says nothing about them. */
      quoteConfirmed: boolean;
    }
  | { decision: "rejected"; expectedVersion: number; reason: string };
export type ShowroomChoice = { id: string; name: string; area: string };
