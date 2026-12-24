import type { CloseReason, EnquiryStatus } from "@/services/fairquote";

export const INBOX_FILTERS = ["new", "sent", "closed", "all"] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number];

export const filterLabel: Record<InboxFilter, string> = {
  new: "New",
  sent: "Passed on",
  closed: "Closed",
  all: "All",
};
export const statusLabel: Record<EnquiryStatus, string> = filterLabel;

export const closeReasonLabel: Record<CloseReason, string> = {
  bought: "Bought the car",
  not_interested: "Not interested any more",
  no_answer: "No answer",
  duplicate: "Sent twice",
  other: "Something else",
};

const eventLabel: Record<string, string> = {
  "enquiry.sent": "Passed to the showroom",
  "enquiry.closed": "Closed",
  "enquiry.email_failed": "The email to the showroom didn’t arrive",
  "enquiry.reopened": "Reopened",
  "enquiry.contact_viewed": "Buyer’s number viewed",
};
export const eventText = (action: string, details: Record<string, unknown> = {}) =>
  action === "enquiry.sent" && details.via === "email"
    ? "Emailed to the showroom automatically"
    : (eventLabel[action] ?? action);
