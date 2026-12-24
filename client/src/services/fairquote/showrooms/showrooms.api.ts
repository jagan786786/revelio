import type { CarVariant } from "../catalogue/catalogue.types";
import type { ApiRequest } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import { toShowroomComparison, type ApiShowroomComparison } from "./showrooms.mapper";
import type { OfferStatus, ShowroomComparison } from "./showrooms.types";

export function createShowroomsApi(request: ApiRequest) {
  return {
    /** Showrooms near a pincode, lowest price first, incomplete quotes last. Public: no sign-in needed. */
    async compareShowrooms(
      params: FairPriceInput & { radiusKm: number },
      variant: CarVariant,
    ): Promise<ShowroomComparison> {
      const query = new URLSearchParams({
        variantId: params.variantId,
        pincode: params.pincode,
        ownerType: params.ownerType,
        paymentMode: params.payment,
        radiusKm: String(params.radiusKm),
        sort: "price",
      });
      const body = await request<ApiShowroomComparison>(`/v1/showrooms?${query}`);
      return toShowroomComparison(body, variant);
    },

    getOfferStatus: (offerId: number) => request<OfferStatus>(`/v1/showroom-offers/${offerId}`),
  };
}
