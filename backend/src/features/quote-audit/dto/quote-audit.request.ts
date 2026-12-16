/**
 * DTO (in): what a valid quote audit request looks like.
 */
import { z } from "zod";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
import { LINE_CODES } from "../models/quote-audit.model.js";

const MAX_LINE_PAISE = 10_00_00_000_00; // ₹10 crore: anything above is a unit mistake

/** POST /v1/quote-audits */
export const quoteAuditBody = z.strictObject({
  variantId: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be a variant id"),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "must be a 6-digit Indian pincode"),
  ownerType: z.enum(OWNER_TYPES).default("individual"),
  paymentMode: z.enum(PAYMENT_MODES).default("cash"),
  asOf: z.iso.date("must be a date like 2026-12-11").optional(),
  lines: z
    .array(
      z.strictObject({
        code: z.enum(LINE_CODES),
        amountPaise: z.number().int().min(0).max(MAX_LINE_PAISE),
      }),
    )
    .min(1, "add at least one line from the quote")
    .max(LINE_CODES.length)
    .refine(
      (lines) => new Set(lines.map((line) => line.code)).size === lines.length,
      "each line code may appear once",
    ),
});
export type QuoteAuditBody = z.output<typeof quoteAuditBody>;
