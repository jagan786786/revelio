/**
 * MODEL: a lead is an enquiry as the showroom's own people see it. The number isn't in it: they ask
 * for it one by one, and that is logged.
 */
import type { ContactChannel } from "../../../shared/domain/contact.js";
import type { EnquiryStatus } from "./enquiry.model.js";

export type Lead = {
  id: string;
  branchId: string;
  variantId: string;
  variantName: string;
  buyerName: string;
  preferredContact: ContactChannel;
  message: string | null;
  status: EnquiryStatus;
  createdAt: Date;
  contactedAt: Date | null;
  saleReportedAt: Date | null;
  /** The buyer's word on it. */
  purchaseAnswer: boolean | null;
  assignedTo: { membershipId: string; name: string | null } | null;
  /** Their thread, when the buyer chose a price of theirs (the quote-requests feature). */
  quoteRequestId: string | null;
};

/** `contacted`: talked to the buyer. `sold`: the dealer says so; the buyer is asked. */
export const LEAD_STEPS = ["contacted", "sold"] as const;
export type LeadStep = (typeof LEAD_STEPS)[number];

/** Asks the buyer whether they bought it. */
export const SALE_REPORTED = "enquiry.sale_reported";
export type SaleReported = { enquiryId: string };
export type LeadNews = {
  branchId: string;
  assignedTo: string | null;
  userId: string;
  showroomName: string;
  variantName: string;
};
