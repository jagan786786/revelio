/**
 * API CLIENT (admin): catalogue and enquiry inbox. Admin network and admin permissions
 * only; the API refuses everyone else.
 */
import type { CloseReason, InboxQuery } from "./admin-models";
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
  closeReason: AdminEnquiry["closeReason"];
  showroomContact: AdminEnquiry["showroomContact"];
};

const toAdminEnquiry = (api: ApiAdminEnquiry): AdminEnquiry => ({
  ...toEnquiry(api),
  buyerName: api.buyerName,
  phone: api.phone,
  consentedAt: api.consentedAt,
  statusChangedAt: api.statusChangedAt,
  closeReason: api.closeReason,
  showroomContact: api.showroomContact,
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

    /** Replaces every editable field (PUT); refused if someone else saved since `version`. */
    updateShowroom(
      id: string,
      showroom: Omit<ShowroomInput, "id">,
      version: number,
    ): Promise<AdminShowroom> {
      return request<AdminShowroom>(
        `/v1/admin/showrooms/${encodeURIComponent(id)}`,
        { ...showroom, version },
        { method: "PUT" },
      );
    },

    createCar(car: NewCar): Promise<NewCar & { id: string }> {
      return request<NewCar & { id: string }>("/v1/admin/variants", car);
    },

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
