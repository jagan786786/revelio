/** DTO (in): what valid purchase reports look like. */
import { z } from "zod";
import { LINE_CODES } from "../../../shared/domain/charge-lines.js";
import { amountPaise, isoDate, showroomId, variantId } from "../../../shared/validation/fields.js";
import {
  invoiceKey,
  PAID_DISCOUNT_KINDS,
  PURCHASE_REPORT_STATUSES,
} from "../models/purchase-report.model.js";

const once = (what: string) => `each ${what} may appear once`;

/** POST /v1/purchase-reports. Which car, for whom and where comes from the quote. */
export const purchaseReportBody = z
  .strictObject({
    quote: z.discriminatedUnion("type", [
      z.strictObject({
        type: z.literal("saved_quote"),
        quoteId: z.uuid(),
        version: z.number().int().positive(),
      }),
      z.strictObject({ type: z.literal("private_offer"), requestId: z.uuid() }),
    ]),
    showroomId: showroomId.nullable().default(null),
    lines: z
      .array(z.strictObject({ code: z.enum(LINE_CODES), amountPaise }))
      .min(1, "add the charges on the invoice")
      .refine((lines) => new Set(lines.map((l) => l.code)).size === lines.length, once("charge")),
    discounts: z
      .array(z.strictObject({ kind: z.enum(PAID_DISCOUNT_KINDS), amountPaise }))
      .default([])
      .refine((all) => new Set(all.map((d) => d.kind)).size === all.length, once("discount")),
    boughtOn: isoDate,
    bookedOn: isoDate.nullable().default(null),
    deliveredOn: isoDate.nullable().default(null),
    evidenceRef: z.string().trim().min(3).max(500),
    consent: z.literal(true, {
      error: "you must agree that we use these amounts, without your name, in our figures",
    }),
  })
  .refine(({ quote, showroomId: at }) => quote.type === "private_offer" || at !== null, {
    path: ["showroomId"],
    error: "say which showroom you bought it from",
  })
  .refine(({ bookedOn, deliveredOn }) => !bookedOn || !deliveredOn || deliveredOn >= bookedOn, {
    path: ["deliveredOn"],
    error: "can't be before the booking",
  })
  .refine(
    ({ lines, discounts }) => {
      const total = lines.reduce((sum, line) => sum + line.amountPaise, 0);
      return total > discounts.reduce((sum, discount) => sum + discount.amountPaise, 0);
    },
    { path: ["discounts"], error: "can't be more than the charges" },
  );

export const reportIdParams = z.object({ reportId: z.uuid("must be a purchase report id") });
/** GET /v1/purchase-reports */
export const myReportsQuery = z.strictObject({ after: z.uuid().optional() });
/** GET /v1/purchase-reports/showrooms */
export const showroomsQuery = z.strictObject({ variantId });
/** GET /v1/admin/purchase-reports */
export const reportsQuery = z.strictObject({
  status: z.enum(PURCHASE_REPORT_STATUSES).optional(),
  after: z.uuid().optional(),
});
const reason = z.string().trim().min(3).max(300);
/** POST /v1/admin/purchase-reports/:reportId/decision */
export const decisionBody = z.discriminatedUnion("decision", [
  z.strictObject({
    decision: z.literal("approved"),
    expectedVersion: z.number().int().positive(),
    reason: reason.nullable().default(null),
    invoiceNo: z
      .string()
      .trim()
      .max(60)
      .refine((text) => /^.{1,40}$/.test(invoiceKey(text)), "the number on the invoice"),
    invoiceDate: isoDate,
    quoteConfirmed: z.boolean().default(false),
  }),
  z.strictObject({
    decision: z.literal("rejected"),
    expectedVersion: z.number().int().positive(),
    reason,
  }),
]);
