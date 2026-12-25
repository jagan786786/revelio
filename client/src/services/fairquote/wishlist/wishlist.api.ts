import { toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import type { WishlistItem, WishlistPage } from "./wishlist.types";

type ApiWishlistItem = {
  id: string;
  variantId: string;
  variantName: string;
  pincode: string;
  ownerType: FairPriceInput["ownerType"];
  paymentMode: FairPriceInput["payment"];
  priceAlerts: boolean;
  lowestPaise: number | null;
};

const toItem = (api: ApiWishlistItem): WishlistItem => ({
  id: api.id,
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
    async listWishlist(after: string | null): Promise<WishlistPage> {
      const query = after ? `?after=${encodeURIComponent(after)}` : "";
      const body = await request<{ data: ApiWishlistItem[]; nextAfter: string | null }>(
        `/v1/wishlist${query}`,
      );
      return { items: body.data.map(toItem), nextAfter: body.nextAfter };
    },

    /** Null when that car isn't on the list for that pincode. */
    async findOnWishlist(variantId: string, pincode: string): Promise<WishlistItem | null> {
      const query = `?pincode=${encodeURIComponent(pincode)}`;
      const { data } = await request<{ data: ApiWishlistItem | null }>(
        `${path(variantId)}${query}`,
      );
      return data && toItem(data);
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
