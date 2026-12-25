/** DTO (in): what valid price-report requests look like. */
import { z } from "zod";
import { LINE_CODES } from "../../../shared/domain/charge-lines.js";
import { amountPaise, purchaseFields } from "../../../shared/validation/fields.js";
import { NEXT_STATUSES, REPORT_STATUSES } from "../models/price-report.model.js";

/** POST /v1/price-reports */
export const priceReportBody = z.strictObject({
  ...purchaseFields,
  subject: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("fair_price") }),
    z.strictObject({ type: z.literal("showroom_quote"), offerId: z.number().int().positive() }),
    z.strictObject({
      type: z.literal("saved_quote"),
      quoteId: z.uuid(),
      version: z.number().int().positive(),
    }),
  ]),
  chargeCode: z.enum([...LINE_CODES, "total"]),
  shownPaise: amountPaise,
  expectedPaise: amountPaise.nullable().default(null),
  message: z
    .string()
    .trim()
    .max(1000)
    .nullable()
    .default(null)
    .transform((text) => (text === "" ? null : text)),
});

export const reportIdParams = z.object({ reportId: z.uuid("must be a report id") });
/** GET /v1/price-reports */
export const myReportsQuery = z.strictObject({
  after: z.uuid("must be a report id").optional(),
});
/** GET /v1/admin/price-reports */
export const reportsQuery = z.strictObject({
  status: z.enum(REPORT_STATUSES).optional(),
  after: z.uuid("must be a report id").optional(),
});
/** PATCH /v1/admin/price-reports/:reportId */
export const answerBody = z
  .strictObject({
    expectedVersion: z.number().int().positive(),
    status: z.enum(NEXT_STATUSES),
    /** The buyer reads it. */
    answer: z.string().trim().min(3).max(500).nullable().default(null),
  })
  .refine((body) => body.status === "in_review" || body.answer !== null, {
    path: ["answer"],
    error: "tell the buyer what you found",
  });

/** The stored "report changed" event, checked when it is read back. */
export const reportChangedEvent = z.object({ reportId: z.uuid() });
