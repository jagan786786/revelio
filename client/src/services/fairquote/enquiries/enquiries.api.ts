import type { CloseReason, InboxQuery } from "../admin/admin.types";
import type { ApiRequest } from "../http/request";
import {
  toAdminEnquiry,
  toEnquiry,
  toEnquiryReceipt,
  type ApiAdminEnquiry,
  type ApiEnquiry,
  type ApiEnquiryReceipt,
} from "./enquiries.mapper";
import type {
  AdminEnquiry,
  Enquiry,
  EnquiryReceipt,
  EnquiryStatus,
  InboxPage,
  NewEnquiry,
} from "./enquiries.types";

export function createEnquiriesApi(request: ApiRequest) {
  return {
    /**
     * Sends an enquiry. `idempotencyKey` is made once per form, so a retry or a double click
     * sends the same key and the API stores one enquiry.
     */
    async sendEnquiry(enquiry: NewEnquiry, idempotencyKey: string): Promise<EnquiryReceipt> {
      const body = await request<ApiEnquiryReceipt>(
        "/v1/enquiries",
        // Only sent after the buyer ticked the consent box (the form requires it).
        { ...enquiry, consent: true },
        { headers: { "idempotency-key": idempotencyKey } },
      );
      return toEnquiryReceipt(body);
    },

    /** The signed-in buyer's own enquiries, newest first. */
    async listMyEnquiries(): Promise<Enquiry[]> {
      const body = await request<{ data: ApiEnquiry[] }>("/v1/enquiries");
      return body.data.map(toEnquiry);
    },

    /** Whether the buyer bought the car at that showroom. */
    answerPurchase: (id: string, bought: boolean): Promise<void> =>
      request(`/v1/enquiries/${encodeURIComponent(id)}/purchase`, { bought }),

    /** enquiries:manage: one page of the inbox, newest first. */
    async listInbox(filter: InboxQuery, after: string | null): Promise<InboxPage> {
      const query = new URLSearchParams();
      if (filter.status) query.set("status", filter.status);
      if (filter.search) query.set("q", filter.search);
      if (filter.showroomId) query.set("showroomId", filter.showroomId);
      if (after) query.set("after", after);
      const body = await request<{ data: ApiAdminEnquiry[]; nextAfter: string | null }>(
        `/v1/admin/enquiries${query.size > 0 ? `?${query}` : ""}`,
      );
      return { enquiries: body.data.map(toAdminEnquiry), nextAfter: body.nextAfter };
    },

    /** "new" reopens a closed one. */
    async setEnquiryStatus(
      id: string,
      status: EnquiryStatus,
      reason: CloseReason | null = null,
    ): Promise<AdminEnquiry> {
      const body = await request<ApiAdminEnquiry>(
        `/v1/admin/enquiries/${encodeURIComponent(id)}`,
        { status, reason },
        { method: "PATCH" },
      );
      return toAdminEnquiry(body);
    },
  };
}
