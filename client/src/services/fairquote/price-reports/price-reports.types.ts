import type { FairPriceInput } from "../pricing/pricing.types";

export const REPORT_STATUSES = ["received", "in_review", "corrected", "not_changed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

/** What a wrong amount was seen on. Rupees. */
export type ReportSubject = {
  purchase: FairPriceInput;
  /** One thing, so that whoever answers knows which. */
  on:
    | { type: "fair_price" }
    | { type: "showroom_quote"; offerId: number }
    | { type: "saved_quote"; quoteId: string; version: number };
  /** The amounts on that page the buyer can point at. */
  amounts: { code: string; label: string; amount: number }[];
};

export type NewPriceReport = Omit<ReportSubject, "amounts"> & {
  code: string;
  shown: number;
  expected: number | null;
  message: string | null;
};

export type PriceReport = FairPriceInput & {
  id: string;
  reference: string;
  variantName: string;
  showroomName: string | null;
  code: string;
  shown: number;
  expected: number | null;
  message: string | null;
  status: ReportStatus;
  answer: string | null;
  /** The corrected quote that took the wrong one's place. */
  replacementOfferId: number | null;
  createdAt: string;
};
export type MyReportsPage = { reports: PriceReport[]; nextAfter: string | null };
export type StaffReport = PriceReport & { version: number };
export type StaffReportsPage = { reports: StaffReport[]; nextAfter: string | null };
export type ReportAnswer = {
  expectedVersion: number;
  status: Exclude<ReportStatus, "received">;
  answer: string | null;
};
