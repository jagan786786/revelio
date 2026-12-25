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
/** Where a page ended: when that car was added, and its id. */
const CURSOR = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z_[0-9a-f-]{36}$/;
/** GET /v1/wishlist */
export const listQuery = z.strictObject({
  after: z
    .string()
    .regex(CURSOR, "must be a nextAfter")
    .refine((after) => !Number.isNaN(Date.parse(after.split("_")[0] ?? "")), "must be a nextAfter")
    .optional(),
});
/** GET and DELETE /v1/wishlist/:variantId?pincode= */
export const placeQuery = z.strictObject({ pincode });

/** The stored "price wanted" event, checked when it is read back. */
export const priceWantedEvent = z.object({
  userId: z.string().min(1),
  ...purchaseFields,
  version: z.number().int().positive(),
});
/** The stored "lower price" event, checked when it is read back. */
export const lowerPriceEvent = z.object({
  userId: z.string().min(1),
  ...purchaseFields,
  offerId: z.number().int().positive(),
  payablePaise: amountPaise,
  previousPaise: amountPaise,
});
