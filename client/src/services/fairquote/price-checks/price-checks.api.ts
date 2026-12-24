import type { ApiRequest } from "../http/request";
import type { SavedPriceCheck } from "./price-checks.types";

type ApiPriceCheck = {
  variantId: string;
  variantName: string;
  pincode: string;
  ownerType: SavedPriceCheck["ownerType"];
  payment: SavedPriceCheck["payment"];
  fairLowPaise: number;
  fairHighPaise: number;
  checkedAt: string;
};

/** The same key the app uses on screen: one record per set of inputs. */
export const priceCheckId = (
  check: Pick<SavedPriceCheck, "variantId" | "pincode" | "ownerType" | "payment">,
) => [check.variantId, check.pincode, check.ownerType, check.payment].join("|");

const toSavedPriceCheck = (api: ApiPriceCheck): SavedPriceCheck => ({
  id: priceCheckId(api),
  variantId: api.variantId,
  variantName: api.variantName,
  pincode: api.pincode,
  ownerType: api.ownerType,
  payment: api.payment,
  fairLow: Math.round(api.fairLowPaise / 100),
  fairHigh: Math.round(api.fairHighPaise / 100),
  checkedAt: api.checkedAt,
});

export function createPriceChecksApi(request: ApiRequest) {
  return {
    async listPriceChecks(): Promise<SavedPriceCheck[]> {
      return (await request<{ data: ApiPriceCheck[] }>("/v1/price-checks")).data.map(
        toSavedPriceCheck,
      );
    },

    /** Idempotent: the same inputs update one record. */
    async savePriceCheck(check: SavedPriceCheck): Promise<SavedPriceCheck> {
      const saved = await request<ApiPriceCheck>(
        "/v1/price-checks",
        {
          variantId: check.variantId,
          pincode: check.pincode,
          ownerType: check.ownerType,
          payment: check.payment,
          fairLowPaise: Math.round(check.fairLow * 100),
          fairHighPaise: Math.round(check.fairHigh * 100),
        },
        { method: "PUT" },
      );
      return toSavedPriceCheck(saved);
    },

    async clearPriceChecks(): Promise<void> {
      await request<void>("/v1/price-checks", undefined, { method: "DELETE" });
    },
  };
}
