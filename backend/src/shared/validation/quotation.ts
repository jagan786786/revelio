/** The charges and benefits of a quotation, as every request that carries one sends them. */
import { z } from "zod";
import { BENEFIT_KINDS, type Benefit, type Charge } from "../domain/benefits.js";
import { LINE_CODES } from "../domain/charge-lines.js";
import { paise } from "../utils/money.js";
import { amountPaise } from "./fields.js";

/** Without these a quote can't be compared (a comparison also checks against the fair lines). */
const REQUIRED_CHARGES = ["ex_showroom", "road_tax", "registration", "insurance"] as const;

export const waitingDays = z.number().int().min(0).max(730).nullable().default(null);

export const quotationFields = {
  charges: z
    .array(z.strictObject({ code: z.enum(LINE_CODES), amountPaise }))
    .min(1)
    .max(LINE_CODES.length)
    .refine(
      (charges) => new Set(charges.map((c) => c.code)).size === charges.length,
      "each charge code may appear once",
    )
    .refine(
      (charges) => REQUIRED_CHARGES.every((code) => charges.some((c) => c.code === code)),
      `a quote must include at least ${REQUIRED_CHARGES.join(", ")}`,
    ),
  benefits: z
    .array(
      z.strictObject({
        kind: z.enum(BENEFIT_KINDS),
        description: z.string().trim().min(2).max(200),
        valuePaise: z.number().int().min(0).max(1_00_00_000_00),
        conditions: z.string().trim().min(2).max(300).nullable().default(null),
      }),
    )
    .max(20)
    .default([]),
};

type QuoteLines = z.output<z.ZodObject<typeof quotationFields>>;

/** Quote lines as the domain types them. */
export function toLines(body: QuoteLines): { charges: Charge[]; benefits: Benefit[] } {
  return {
    charges: body.charges.map(({ code, amountPaise: amount }) => ({ code, amount: paise(amount) })),
    benefits: body.benefits.map(({ valuePaise, ...rest }) => ({
      ...rest,
      value: paise(valuePaise),
    })),
  };
}
