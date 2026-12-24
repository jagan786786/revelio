import type { FairPriceInput } from "../pricing/pricing.types";

/** One fair-price check the buyer ran (rupees). Same inputs → same id. */
export type SavedPriceCheck = {
  id: string;
  variantId: string;
  variantName: string;
  pincode: string;
  ownerType: FairPriceInput["ownerType"];
  payment: FairPriceInput["payment"];
  fairLow: number;
  fairHigh: number;
  checkedAt: string;
};
