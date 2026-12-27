/** DTO (in): what valid market requests look like. */
import { z } from "zod";
import { OWNER_TYPES, PAYMENT_MODES } from "../../../shared/domain/purchase.js";
import { variantId } from "../../../shared/validation/fields.js";
import { monthsBetween } from "../engine/months.js";
import { METRICS, REVIEW_STATUSES } from "../models/market.model.js";

/** Three years: enough to compare the same month across them. */
export const MAX_MONTHS = 36;

/** "TG-Hyderabad", as GET /v1/market/cities gives it. */
const city = z.string().regex(/^[A-Z]{2}-.{2,80}$/, "must be a city's id");
const month = z.string().regex(/^20[0-9]{2}-(0[1-9]|1[0-2])$/, "must be a month like 2026-12");

/** GET /v1/market/trends */
export const trendQuery = z
  .strictObject({
    ...{ city, variantId },
    ownerType: z.enum(OWNER_TYPES).default("individual"),
    paymentMode: z.enum(PAYMENT_MODES).default("cash"),
    metric: z.enum(METRICS).default("payable"),
    from: month.optional(),
    to: month.optional(),
  })
  .refine((query) => query.from === undefined || query.to !== undefined, {
    path: ["to"],
    error: "send both months, or only the last",
  })
  .refine(
    ({ from, to }) => {
      if (from === undefined || to === undefined) return true;
      const months = monthsBetween(from, to);
      return months >= 1 && months <= MAX_MONTHS;
    },
    { path: ["from"], error: `ask for 1 to ${String(MAX_MONTHS)} months` },
  );

/** GET /v1/market/insurance */
export const insuranceQuery = z.strictObject({ city, variantId });
/** GET /v1/market/dealer-accuracy */
export const accuracyQuery = z.strictObject({ city });

/** GET /v1/admin/market/reviews */
export const reviewsQuery = z.strictObject({
  status: z.enum(REVIEW_STATUSES).optional(),
  after: z.uuid("must be a review id").optional(),
});
export const reviewIdParams = z.object({ reviewId: z.uuid("must be a review id") });
/** POST /v1/admin/market/reviews/:reviewId/decision */
export const decisionBody = z.strictObject({
  expectedVersion: z.number().int().positive(),
  decision: z.enum(["keep", "exclude"]),
  reason: z.string().trim().min(3).max(300),
});
