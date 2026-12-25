import type { FairPriceInput } from "../pricing/pricing.types";

export type WishlistItem = FairPriceInput & {
  variantName: string;
  priceAlerts: boolean;
  /** The lowest complete showroom price when we last looked (rupees). */
  lowest: number | null;
};
