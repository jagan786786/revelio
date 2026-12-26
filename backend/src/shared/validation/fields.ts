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

/** Indian mobile numbers, stored as +91XXXXXXXXXX: accepts "98490 12345" or "+91 98490-12345". */
export const indianMobile = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, ""))
  .transform((value) => (value.startsWith("+91") ? value : `+91${value.replace(/^0/, "")}`))
  .pipe(z.string().regex(/^\+91[6-9][0-9]{9}$/, "must be a 10-digit Indian mobile number"));

/** Who a showroom may get in touch with, and that they agreed to it (DPDP consent). */
export const buyerContactFields = {
  buyerName: z.string().trim().min(2).max(80),
  phone: indianMobile,
  consent: z.literal(true, {
    error: "the buyer must agree to share their name and number with the showroom",
  }),
};

/** The same key again is the same request: a retry or a second tap makes nothing new. */
export const idempotencyHeaders = z.object({
  "idempotency-key": z
    .string({ error: "send an Idempotency-Key header" })
    .regex(/^[A-Za-z0-9_-]{8,64}$/, "8 to 64 letters, digits, - or _"),
});

/** A place in a list ordered by time: when that row was made, to the microsecond, and its id. */
export type MomentCursor = { at: string; id: string };
const moment = z.iso
  .datetime({ precision: 6 })
  .refine((at) => at >= "2000", "must be in this century");

/** `nextAfter` of such a list, "<time>_<id>", read back. Anything else is a 400, not a failed query. */
export const momentCursor = z.string().transform((text, context): MomentCursor => {
  const [at, id, ...rest] = text.split("_");
  const cursor = z.object({ at: moment, id: z.uuid() }).safeParse({ at, id });
  if (cursor.success && rest.length === 0) return cursor.data;
  context.addIssue({ code: "custom", message: "must be the nextAfter of a page" });
  return z.NEVER;
});
export const toMomentCursor = ({ at, id }: MomentCursor): string => `${at}_${id}`;
