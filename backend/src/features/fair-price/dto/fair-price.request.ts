/**
 * SCHEMAS: what a valid request looks like. The controller parses every query and body
 * with these before the service sees it.
 */
import { z } from "zod";
import { amountPaise } from "../../../shared/validation/fields.js";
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

/** GET /v1/budget-matches?budgetPaise=&pincode=&ownerType=&paymentMode= */
export const budgetQuery = z.strictObject({
  budgetPaise: z.coerce.number().pipe(amountPaise.min(1)),
  pincode: fairPriceQuery.shape.pincode,
  ownerType: fairPriceQuery.shape.ownerType,
  paymentMode: fairPriceQuery.shape.paymentMode,
});

export type FairPriceQuery = z.output<typeof fairPriceQuery>;
