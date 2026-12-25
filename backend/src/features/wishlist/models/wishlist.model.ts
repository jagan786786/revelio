/** MODEL: cars a buyer shortlisted, each for a place. Integer paise. */
import type { OwnerType, PaymentMode } from "../../../shared/domain/purchase.js";

export type ShortlistedPurchase = {
  variantId: string;
  pincode: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
};

export type WishlistItem = ShortlistedPurchase & {
  id: string;
  variantName: string;
  priceAlerts: boolean;
  /** The lowest complete showroom price when we last looked; null when there was none. */
  lowestPaise: number | null;
  createdAt: string;
};

/** The lowest complete quote a buyer would see on the Showrooms page. */
export type LowestOffer = { offerId: number; payablePaise: number; showroomName: string };

/** PORT: met by the showrooms feature (container.ts). Null when there is no complete quote. */
export interface LowestOfferSource {
  find(purchase: ShortlistedPurchase): Promise<LowestOffer | null>;
}

/** A shortlisted car as it was at `version`, whose lowest price is about to be looked up. */
export type Watched = ShortlistedPurchase & { userId: string; version: number };

/** Stored when a car is saved: its lowest price is still to be looked up. */
export const PRICE_WANTED = "wishlist.price_wanted";
export const LOWER_PRICE = "wishlist.lower_price";
/** Stored for the outbox with the new lowest price, one per buyer. */
export type LowerPrice = ShortlistedPurchase & {
  userId: string;
  offerId: number;
  payablePaise: number;
  previousPaise: number;
};
