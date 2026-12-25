import type { FairPriceInput } from "../pricing/pricing.types";

export type WishlistItem = FairPriceInput & {
  id: string;
  variantName: string;
  priceAlerts: boolean;
  /** The lowest complete showroom price when we last looked (rupees). */
  lowest: number | null;
};
export type WishlistPage = { items: WishlistItem[]; nextAfter: string | null };
