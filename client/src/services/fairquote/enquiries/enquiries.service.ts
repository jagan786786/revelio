import type { CloseReason, InboxQuery } from "../admin/admin.types";
import { liveApi } from "../session";
import type {
  AdminEnquiry,
  Enquiry,
  EnquiryReceipt,
  EnquiryStatus,
  InboxPage,
  NewEnquiry,
} from "./enquiries.types";

/** Sends an enquiry to a showroom (signed in). */
export async function sendEnquiry(
  enquiry: NewEnquiry,
  idempotencyKey: string,
): Promise<EnquiryReceipt> {
  return liveApi.sendEnquiry(enquiry, idempotencyKey);
}

/** The signed-in buyer's enquiries. */
export async function listMyEnquiries(): Promise<Enquiry[]> {
  return liveApi.listMyEnquiries();
}

export async function answerPurchase(id: string, bought: boolean): Promise<void> {
  return liveApi.answerPurchase(id, bought);
}

/** Admin: one page of the enquiry inbox; `after` is the previous page's `nextAfter`. */
export async function listInbox(
  query: InboxQuery,
  after: string | null = null,
): Promise<InboxPage> {
  return liveApi.listInbox(query, after);
}

export async function setEnquiryStatus(
  id: string,
  status: EnquiryStatus,
  reason: CloseReason | null = null,
): Promise<AdminEnquiry> {
  return liveApi.setEnquiryStatus(id, status, reason);
}
