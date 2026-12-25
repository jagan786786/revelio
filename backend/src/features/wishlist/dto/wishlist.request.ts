/** DTO (in): what valid shortlist requests look like. */
import { z } from "zod";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
import {
  amountPaise,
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
/** DELETE /v1/wishlist/:variantId?pincode= */
export const removeQuery = z.strictObject({ pincode });

/** The stored "lower price" event, checked when it is read back. */
export const lowerPriceEvent = z.object({
  userId: z.string().min(1),
  ...purchaseFields,
  offerId: z.number().int().positive(),
  payablePaise: amountPaise,
  previousPaise: amountPaise,
});
