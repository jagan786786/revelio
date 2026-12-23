/**
 * SCHEMAS: what a valid request looks like. The controller parses every query and body
 * with these before the service sees it.
 */
import { z } from "zod";
import { OWNER_TYPES, PAYMENT_MODES } from "../models/fair-price.model.js";

const isoDate = z.iso.date("must be a date like 2026-12-11");
const variantId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a variant id");

/** GET /v1/fair-price?variantId=&pincode=&ownerType=&paymentMode=&asOf= */
export const fairPriceQuery = z.strictObject({
  variantId,
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit Indian pincode"),
  ownerType: z.enum(OWNER_TYPES).default("individual"),
  paymentMode: z.enum(PAYMENT_MODES).default("cash"),
  asOf: isoDate.optional(),
});

// ₹1 lakh to ₹10 crore: anything outside is almost certainly a typo in units.
const amountPaise = z.number().int().min(1_00_000_00).max(10_00_00_000_00);
const source = z.string().trim().min(3).max(200);
const sourceUrl = z
  .url({ protocol: /^https$/ })
  .max(500)
  .nullable()
  .default(null);
/** Set after the admin has seen the "far from the last price" warning. */
const confirmUnusual = z.boolean().default(false);
/** With it: the warning they said yes to. If things changed since, they are asked again. */
const reviewedWarning = z.string().max(1_000).optional();

/** GET /v1/admin/ex-showroom-prices */
export const priceListQuery = z.object({
  variantId: variantId.optional(),
  stateCode: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  after: z.coerce.number().int().positive().optional(),
});

export const priceIdParams = z.object({ priceId: z.coerce.number().int().positive() });

/** POST /v1/admin/ex-showroom-prices/:priceId/correct. The dates stay as they were. */
export const correctPriceBody = z.strictObject({
  amountPaise,
  source,
  sourceUrl,
  reason: z.string().trim().min(3).max(300),
  confirmUnusual,
  reviewedWarning,
});

/** POST /v1/admin/ex-showroom-prices/:priceId/withdraw */
export const withdrawBody = z.strictObject({ reason: z.string().trim().min(3).max(300) });

export type FairPriceQuery = z.output<typeof fairPriceQuery>;

/** POST /v1/admin/ex-showroom-prices */
export const newExShowroomPriceBody = z.strictObject({
  variantId,
  stateCode: z.string().regex(/^[A-Z]{2}$/, "must be a 2-letter state code like TG"),
  amountPaise,
  effectiveFrom: isoDate,
  source,
  sourceUrl,
  confirmUnusual,
  reviewedWarning,
});
/** One row of POST /v1/admin/imports/ex-showroom-prices */
export const priceRow = newExShowroomPriceBody.omit({
  confirmUnusual: true,
  reviewedWarning: true,
});

export type NewExShowroomPriceBody = z.output<typeof newExShowroomPriceBody>;
