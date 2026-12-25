/** Fields that requests of several features share, so they all accept the same values. */
import { z } from "zod";
import { OWNER_TYPES, PAYMENT_MODES } from "../domain/purchase.js";

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const variantId = z.string().regex(SLUG, "must be a variant id").max(120);
export const showroomId = z.string().regex(SLUG, "must be a showroom id").max(120);
export const pincode = z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit Indian pincode");
export const isoDate = z.iso.date("must be a date like 2026-12-11");
/** Up to ₹10 crore: anything above is a unit mistake. */
export const amountPaise = z.number().int().min(0).max(10_00_00_000_00);

/** Which car, for whom, where and how it is paid. */
export const purchaseFields = {
  variantId,
  pincode,
  ownerType: z.enum(OWNER_TYPES),
  paymentMode: z.enum(PAYMENT_MODES),
};

/** The same key again is the same request: a retry or a second tap makes nothing new. */
export const idempotencyHeaders = z.object({
  "idempotency-key": z
    .string({ error: "send an Idempotency-Key header" })
    .regex(/^[A-Za-z0-9_-]{8,64}$/, "8 to 64 letters, digits, - or _"),
});
