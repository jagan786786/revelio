import { toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import { toApiQuoteFields } from "./admin-tools.api";
import type {
  Confirmation,
  NewExShowroomPrice,
  NewShowroomOffer,
  PublishedExShowroomPrice,
  PublishedShowroomOffer,
} from "./admin.types";

export function createAdminApi(request: ApiRequest) {
  return {
    /** Admin only: the API answers 403 unless the session's role is admin. */
    async publishExShowroomPrice(
      price: NewExShowroomPrice,
      options: Partial<Confirmation> = {},
    ): Promise<PublishedExShowroomPrice> {
      const body = await request<{
        id: number;
        variantId: string;
        stateCode: string;
        amountPaise: number;
        validFrom: string;
        supersededId: number | null;
      }>("/v1/admin/ex-showroom-prices", {
        variantId: price.variantId,
        stateCode: price.stateCode,
        amountPaise: Math.round(price.amountRupees * 100),
        effectiveFrom: price.effectiveFrom,
        source: price.source,
        sourceUrl: price.sourceUrl,
        confirmUnusual: options.confirmUnusual ?? false,
        reviewedWarning: options.reviewedWarning,
      });
      return {
        id: body.id,
        variantId: body.variantId,
        stateCode: body.stateCode,
        amountRupees: toRupees(body.amountPaise),
        validFrom: body.validFrom,
        supersededId: body.supersededId,
      };
    },

    /** Admin (offers:publish): record a showroom's quote. Rupees in, paise to the API. */
    async publishShowroomOffer(
      offer: NewShowroomOffer,
      options: { confirmUnusual?: boolean } = {},
    ): Promise<PublishedShowroomOffer> {
      return request<PublishedShowroomOffer>("/v1/admin/showroom-offers", {
        showroomId: offer.showroomId,
        variantId: offer.variantId,
        ownerType: offer.ownerType,
        effectiveFrom: offer.effectiveFrom,
        ...toApiQuoteFields(offer),
        confirmUnusual: options.confirmUnusual ?? false,
      });
    },
  };
}
