import type { CloseReason, InboxQuery } from "../admin/admin.types";
import { needsApi } from "../http/request";
import { liveApi } from "../session";
import type {
  AdminEnquiry,
  Enquiry,
  EnquiryReceipt,
  EnquiryStatus,
  InboxPage,
  NewEnquiry,
} from "./enquiries.types";

/** Sends an enquiry to a showroom (signed in). Needs the live API. */
export async function sendEnquiry(
  enquiry: NewEnquiry,
  idempotencyKey: string,
): Promise<EnquiryReceipt> {
  if (!liveApi) throw needsApi("contact showrooms");
  return liveApi.sendEnquiry(enquiry, idempotencyKey);
}

/** The signed-in buyer's enquiries; none in the demo. */
export async function listMyEnquiries(): Promise<Enquiry[]> {
  return liveApi ? liveApi.listMyEnquiries() : [];
}

export async function answerPurchase(id: string, bought: boolean): Promise<void> {
  if (!liveApi) throw needsApi("answer");
  return liveApi.answerPurchase(id, bought);
}

/** Admin: one page of the enquiry inbox; `after` is the previous page's `nextAfter`. */
export async function listInbox(
  query: InboxQuery,
  after: string | null = null,
): Promise<InboxPage> {
  if (!liveApi) throw needsApi("see enquiries");
  return liveApi.listInbox(query, after);
}

export async function setEnquiryStatus(
  id: string,
  status: EnquiryStatus,
  reason: CloseReason | null = null,
): Promise<AdminEnquiry> {
  if (!liveApi) throw needsApi("update enquiries");
  return liveApi.setEnquiryStatus(id, status, reason);
}
