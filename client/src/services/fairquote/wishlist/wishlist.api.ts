import { toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import type { WishlistItem } from "./wishlist.types";

type ApiWishlistItem = {
  variantId: string;
  variantName: string;
  pincode: string;
  ownerType: FairPriceInput["ownerType"];
  paymentMode: FairPriceInput["payment"];
  priceAlerts: boolean;
  lowestPaise: number | null;
};

const toItem = (api: ApiWishlistItem): WishlistItem => ({
  variantId: api.variantId,
  variantName: api.variantName,
  pincode: api.pincode,
  ownerType: api.ownerType,
  payment: api.paymentMode,
  priceAlerts: api.priceAlerts,
  lowest: api.lowestPaise === null ? null : toRupees(api.lowestPaise),
});
const path = (variantId: string) => `/v1/wishlist/${encodeURIComponent(variantId)}`;

export function createWishlistApi(request: ApiRequest) {
  return {
    async listWishlist(): Promise<WishlistItem[]> {
      return (await request<{ data: ApiWishlistItem[] }>("/v1/wishlist")).data.map(toItem);
    },

    /** Idempotent: a car is on the list once for a pincode, however often this is sent. */
    async saveToWishlist(purchase: FairPriceInput, priceAlerts: boolean): Promise<WishlistItem> {
      const { variantId, pincode, ownerType, payment } = purchase;
      const body = { pincode, ownerType, paymentMode: payment, priceAlerts };
      return toItem(await request<ApiWishlistItem>(path(variantId), body, { method: "PUT" }));
    },

    removeFromWishlist(variantId: string, pincode: string): Promise<void> {
      const query = `?pincode=${encodeURIComponent(pincode)}`;
      return request<void>(`${path(variantId)}${query}`, undefined, { method: "DELETE" });
    },
  };
}
