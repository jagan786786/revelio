import type { ApiRequest } from "../http/request";
import type { Coverage } from "./coverage";
import { toVariant, type ApiVariant } from "./catalogue.mapper";
import type { AdminShowroom, CarVariant, NewCar, ShowroomInput } from "./catalogue.types";

const emailCheck = (id: string) => `/v1/admin/showrooms/${encodeURIComponent(id)}/email-check`;

export function createCatalogueApi(request: ApiRequest) {
  return {
    async listVariants(): Promise<CarVariant[]> {
      const body = await request<{ data: ApiVariant[] }>("/v1/variants");
      return body.data.map((variant) => toVariant(variant));
    },
    getCoverage: () => request<Coverage>("/v1/coverage"),
    /** catalogue:manage / offers:publish: every showroom, active or not. */
    async listAdminShowrooms(): Promise<AdminShowroom[]> {
      return (await request<{ data: AdminShowroom[] }>("/v1/admin/showrooms")).data;
    },

    createShowroom(showroom: ShowroomInput): Promise<AdminShowroom> {
      return request<AdminShowroom>("/v1/admin/showrooms", showroom);
    },

    /** Emails a code to the showroom's address, to be read out on the phone. */
    sendShowroomEmailCode(id: string): Promise<void> {
      return request<void>(emailCheck(id), undefined, { method: "POST" });
    },

    confirmShowroomEmail(id: string, code: string): Promise<void> {
      return request<void>(`${emailCheck(id)}/confirm`, { code });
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
  };
}
