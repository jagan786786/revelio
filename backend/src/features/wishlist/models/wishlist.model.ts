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

/** A complete quote, and what this buyer would pay for it. */
export type Offered = { offerId: number; payablePaise: number };

/** PORT: met by the showrooms feature (container.ts). */
export interface OfferSource {
  /** The complete quotes on the buyer's Showrooms page now, lowest first. */
  find(purchase: ShortlistedPurchase): Promise<Offered[]>;
}

/** A quote that ended because the same showroom has a new one from that day on, and which. */
export type Replacement = {
  offerId: number;
  nextOfferId: number;
  /** Buyers can see the new one; until then it waits for a review. */
  approved: boolean;
};

/** What the last look at a car's offers left behind. */
export type PriceMemory = {
  /** The offers there were, and those replaced since; null = nobody has looked yet. */
  known: Offered[] | null;
  /** Of the known ones. */
  replacements: Replacement[];
};

/** A shortlisted car as it was at `version`, whose offers are about to be looked at. */
export type Watched = ShortlistedPurchase & { id: string; userId: string; version: number };

/** The rest of the buyers to look at after a change, from this item on: a page of them at a time. */
export const MORE_WATCHERS = "wishlist.more_watchers";
/** Stored when a car is saved, or a look failed: its lowest price is still to be looked up. */
export const PRICE_WANTED = "wishlist.price_wanted";
export const LOWER_PRICE = "wishlist.lower_price";
/** Stored for the outbox with the new lowest price, one per buyer. */
export type LowerPrice = ShortlistedPurchase & {
  userId: string;
  subscription: number;
  offerId: number;
  payablePaise: number;
  previousPaise: number;
};
