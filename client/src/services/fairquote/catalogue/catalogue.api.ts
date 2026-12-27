import { FairQuoteApiError, type ApiRequest } from "../http/request";
import type { Coverage } from "./coverage";
import type { Place, PricedState } from "./places";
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
    async listStates(): Promise<PricedState[]> {
      return (await request<{ data: PricedState[] }>("/v1/states")).data;
    },
    async searchPlaces(typed: string, stateCode: string | null): Promise<Place[]> {
      const query = new URLSearchParams({ q: typed, ...(stateCode && { state: stateCode }) });
      return (await request<{ data: Place[] }>(`/v1/places?${query}`)).data;
    },
    async findPlace(pincode: string): Promise<Place | null> {
      try {
        return await request<Place>(`/v1/places/${encodeURIComponent(pincode)}`);
      } catch (error) {
        if (error instanceof FairQuoteApiError && error.status === 404) return null;
        throw error;
      }
    },
    /** In the body, not the address: where somebody is belongs in no log. */
    async findNearestPlace(point: { latitude: number; longitude: number }): Promise<Place | null> {
      return (await request<{ nearest: Place | null }>("/v1/nearest-pincode", point)).nearest;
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
