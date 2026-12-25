/** DTO (in): POST /v1/ownership-estimates */
import { z } from "zod";
import { amountPaise } from "../../../shared/validation/fields.js";

export const ownershipBody = z.strictObject({
  purchasePaise: amountPaise.min(1),
  /** Paid in these five years, not over the whole loan (`within` of a loan estimate). */
  loanInterestPaise: amountPaise.default(0),
  kmPerYear: z.number().int().min(100, "at least 100 km a year").max(200_000),
  /** Per litre, kilogram or kilowatt-hour; 18.5 is fine. */
  kmPerUnit: z.number().min(1, "at least 1 km").max(100),
  pricePerUnitPaise: amountPaise.max(1_000_00),
  insurancePerYearPaise: amountPaise,
  servicingPerYearPaise: amountPaise,
  /** 5000 = half the price after five years. */
  resaleShareBps: z.number().int().min(0).max(10_000),
});
