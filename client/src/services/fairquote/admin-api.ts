/**
 * API CLIENT (admin): catalogue and enquiry inbox. Admin network and admin permissions
 * only; the API refuses everyone else.
 */
import type { ApiRequest } from "./api-client";
import type {
  AdminEnquiry,
  AdminShowroom,
  EnquiryStatus,
  InboxPage,
  NewCar,
  ShowroomInput,
} from "./models";
import { toEnquiry, type ApiEnquiry } from "./showroom-mappers";

type ApiAdminEnquiry = ApiEnquiry & {
  buyerName: string;
  phone: string;
  consentedAt: string | null;
  statusChangedAt: string | null;
};

const toAdminEnquiry = (api: ApiAdminEnquiry): AdminEnquiry => ({
  ...toEnquiry(api),
  buyerName: api.buyerName,
  phone: api.phone,
  consentedAt: api.consentedAt,
  statusChangedAt: api.statusChangedAt,
});

export function createAdminApi(request: ApiRequest) {
  return {
    /** catalogue:manage / offers:publish: every showroom, active or not. */
    async listAdminShowrooms(): Promise<AdminShowroom[]> {
      return (await request<{ data: AdminShowroom[] }>("/v1/admin/showrooms")).data;
    },

    createShowroom(showroom: ShowroomInput): Promise<AdminShowroom> {
      return request<AdminShowroom>("/v1/admin/showrooms", showroom);
    },

    /** Replaces every editable field (PUT). */
    updateShowroom(id: string, showroom: Omit<ShowroomInput, "id">): Promise<AdminShowroom> {
      return request<AdminShowroom>(`/v1/admin/showrooms/${encodeURIComponent(id)}`, showroom, {
        method: "PUT",
      });
    },

    createCar(car: NewCar): Promise<NewCar & { id: string }> {
      return request<NewCar & { id: string }>("/v1/admin/variants", car);
    },

    /** enquiries:manage: one page of the inbox, newest first. */
    async listInbox(status: EnquiryStatus | null, after: string | null): Promise<InboxPage> {
      const query = new URLSearchParams();
      if (status) query.set("status", status);
      if (after) query.set("after", after);
      const body = await request<{ data: ApiAdminEnquiry[]; nextAfter: string | null }>(
        `/v1/admin/enquiries${query.size > 0 ? `?${query}` : ""}`,
      );
      return { enquiries: body.data.map(toAdminEnquiry), nextAfter: body.nextAfter };
    },

    async setEnquiryStatus(id: string, status: "sent" | "closed"): Promise<AdminEnquiry> {
      const body = await request<ApiAdminEnquiry>(
        `/v1/admin/enquiries/${encodeURIComponent(id)}`,
        { status },
        { method: "PATCH" },
      );
      return toAdminEnquiry(body);
    },
  };
}
