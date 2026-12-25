/** MODEL: a buyer says that an amount we show is wrong, and what became of it. Integer paise. */
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";

export const REPORT_STATUSES = ["received", "in_review", "corrected", "not_changed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];
/** What staff can move an open report to; the last two close it, with an answer for the buyer. */
export const NEXT_STATUSES = ["in_review", "corrected", "not_changed"] as const;
export type NextStatus = (typeof NEXT_STATUSES)[number];

/** What the wrong amount was on. Always one thing, so that whoever answers knows which. */
export type ReportSubject =
  | { type: "fair_price" }
  | { type: "showroom_quote"; offerId: number }
  /** The buyer's own. */
  | { type: "saved_quote"; quoteId: string; version: number };

export type NewReport = {
  userId: string;
  key: string;
  reference: string;
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  subject: ReportSubject;
  /** A charge's code, or "total". */
  chargeCode: string;
  shownPaise: number;
  expectedPaise: number | null;
  message: string | null;
};

type Details = Omit<NewReport, "userId" | "key" | "subject">;

export type PriceReport = Details & {
  /** The showroom's quote it is about, if it is. */
  offerId: number | null;
  /** The saved quote it is about, if it is. */
  savedQuote: { quoteId: string; version: number } | null;
  id: string;
  variantName: string;
  showroomName: string | null;
  status: ReportStatus;
  /** For the buyer. */
  answer: string | null;
  /** The quote that replaced the wrong one, once there is one that buyers can see. */
  replacementOfferId: number | null;
  createdAt: string;
  statusChangedAt: string;
};

/** Goes up with every change, so that two people can't both answer it. */
export type StaffReport = PriceReport & { version: number };

export type Answer = {
  reportId: string;
  expectedVersion: number;
  status: NextStatus;
  answer: string | null;
  by: string;
};

export const PRICE_REPORT_CHANGED = "price_report.changed";

export type ReportChange = {
  reportId: string;
  userId: string;
  reference: string;
  status: ReportStatus;
  variantName: string;
};
