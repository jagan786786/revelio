/**
 * DTO (in): a price check to save.
 */
import { z } from "zod";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";

const PAISE = z.number().int().positive().max(1_000_000_000_00);

/** PUT /v1/price-checks */
export const priceCheckBody = z
  .strictObject({
    variantId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a variant id"),
    pincode: z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit pincode"),
    ownerType: z.enum(OWNER_TYPES),
    payment: z.enum(PAYMENT_MODES),
    fairLowPaise: PAISE,
    fairHighPaise: PAISE,
  })
  .refine((check) => check.fairHighPaise >= check.fairLowPaise, {
    path: ["fairHighPaise"],
    error: "must be at least fairLowPaise",
  });
