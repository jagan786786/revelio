/** DTO (in): what valid shortlist requests look like. */
import { z } from "zod";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
import { offersChangedEvent } from "../../../shared/domain/offers-changed.js";
import {
  amountPaise,
  momentCursor,
  pincode,
  purchaseFields,
  variantId,
} from "../../../shared/validation/fields.js";

export const variantParams = z.object({ variantId });
/** PUT /v1/wishlist/:variantId */
export const wishlistBody = z.strictObject({
  pincode,
  ownerType: z.enum(OWNER_TYPES).default("individual"),
  paymentMode: z.enum(PAYMENT_MODES).default("cash"),
  /** Off unless the buyer asks for it. */
  priceAlerts: z.boolean().default(false),
});
/** GET /v1/wishlist */
export const listQuery = z.strictObject({ after: momentCursor.optional() });
/** GET and DELETE /v1/wishlist/:variantId?pincode= */
export const placeQuery = z.strictObject({ pincode });

/** The stored "price wanted" event, checked when it is read back. */
export const priceWantedEvent = z.object({
  id: z.uuid(),
  userId: z.string().min(1),
  ...purchaseFields,
  version: z.number().int().positive(),
});
/** The stored "more watchers" event, checked when it is read back. */
export const moreWatchersEvent = offersChangedEvent.extend({ after: z.uuid() });
/** The stored "lower price" event, checked when it is read back. */
export const lowerPriceEvent = z.object({
  userId: z.string().min(1),
  ...purchaseFields,
  subscription: z.number().int().positive(),
  offerId: z.number().int().positive(),
  payablePaise: amountPaise,
  previousPaise: amountPaise,
});
