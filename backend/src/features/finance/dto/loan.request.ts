/** DTO (in): POST /v1/loan-estimates */
import { z } from "zod";
import { amountPaise } from "../../../shared/validation/fields.js";

export const loanBody = z
  .strictObject({
    pricePaise: amountPaise.min(1),
    downPaymentPaise: amountPaise.default(0),
    /** 950 = 9.5% a year. 0 = no interest. */
    annualRateBps: z.number().int().min(0).max(4_000, "40% a year at most"),
    months: z.number().int().min(1, "at least one month").max(120, "ten years at most"),
    /** The first months to report apart: five years, as the ownership estimate. */
    withinMonths: z.number().int().min(1).max(120).default(60),
  })
  .refine((loan) => loan.downPaymentPaise <= loan.pricePaise, {
    path: ["downPaymentPaise"],
    error: "can't be more than the price",
  });
