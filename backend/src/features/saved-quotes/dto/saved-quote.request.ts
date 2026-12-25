/** DTO (in): what valid saved-quote requests look like. */
import { z } from "zod";
import { LINE_CODES } from "../../../shared/domain/charge-lines.js";
import {
  amountPaise,
  isoDate,
  purchaseFields,
  showroomId,
} from "../../../shared/validation/fields.js";
import { DISCOUNT_KINDS } from "../models/saved-quote.model.js";

const once = (what: string) => `each ${what} may appear once`;

const quoteFields = {
  name: z.string().trim().min(1, "give it a name").max(80),
  dealerName: z.string().trim().min(1).max(120).nullable().default(null),
  showroomId: showroomId.nullable().default(null),
  quotedOn: isoDate,
  expiresOn: isoDate.nullable().default(null),
  ...purchaseFields,
  lines: z
    .array(z.strictObject({ code: z.enum(LINE_CODES), amountPaise }))
    .min(1, "add at least one charge from the quote")
    .refine((lines) => new Set(lines.map((l) => l.code)).size === lines.length, once("charge")),
  discounts: z
    .array(
      z.strictObject({
        kind: z.enum(DISCOUNT_KINDS),
        amountPaise: amountPaise.min(1),
        applies: z.boolean().default(false),
      }),
    )
    .default([])
    .refine((all) => new Set(all.map((d) => d.kind)).size === all.length, once("discount"))
    // Nobody has to qualify for a cash discount.
    .transform((all) => all.map((d) => (d.kind === "cash" ? { ...d, applies: true } : d))),
};
const datesInOrder = (quote: { quotedOn: string; expiresOn: string | null }) =>
  quote.expiresOn === null || quote.expiresOn >= quote.quotedOn;
const EXPIRY = { path: ["expiresOn"], error: "can't be before the date of the quote" };

/** POST /v1/saved-quotes */
export const saveQuoteBody = z.strictObject(quoteFields).refine(datesInOrder, EXPIRY);
/** POST /v1/saved-quotes/:quoteId/versions */
export const reviseQuoteBody = z
  .strictObject({ expectedVersion: z.number().int().positive(), ...quoteFields })
  .refine(datesInOrder, EXPIRY);

export const quoteIdParams = z.object({ quoteId: z.uuid("must be a saved quote id") });
/** GET /v1/saved-quotes */
export const listQuery = z.strictObject({ after: z.uuid("must be a saved quote id").optional() });
/** GET /v1/saved-quotes/:quoteId */
export const versionQuery = z.strictObject({
  version: z.coerce.number().int().positive().optional(),
});
