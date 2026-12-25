import type { ApiRequest } from "../http/request";
import type { Coverage } from "./coverage";
import { toVariant, type ApiVariant } from "./catalogue.mapper";
import type {
  AdminShowroom,
  CarVariant,
  CheckedChannel,
  NewCar,
  ShowroomInput,
} from "./catalogue.types";

const contactCheck = (id: string, channel: CheckedChannel) =>
  `/v1/admin/showrooms/${encodeURIComponent(id)}/${channel}-check`;

export function createCatalogueApi(request: ApiRequest) {
  return {
    async listVariants(): Promise<CarVariant[]> {
      const body = await request<{ data: ApiVariant[] }>("/v1/variants");
      return body.data.map((variant) => toVariant(variant));
    },
    /** In the body, not the address: where somebody is belongs in no log. */
    async findNearestPincode(point: {
      latitude: number;
      longitude: number;
    }): Promise<{ pincode: string; locality: string } | null> {
      type Answer = { nearest: { pincode: string; locality: string } | null };
      return (await request<Answer>("/v1/nearest-pincode", point)).nearest;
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
      return request<void>(contactCheck(id, "email"), undefined, { method: "POST" });
    },

    confirmShowroomEmail(id: string, code: string): Promise<void> {
      return request<void>(`${contactCheck(id, "email")}/confirm`, { code });
    },

    /** The admin's word that they checked this number, and how. */
    confirmShowroomWhatsApp(id: string, whatsapp: string, how: string): Promise<void> {
      return request<void>(contactCheck(id, "whatsapp"), { whatsapp, how });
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
