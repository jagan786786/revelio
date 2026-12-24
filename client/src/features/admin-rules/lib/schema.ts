import { z } from "zod";

const percent = (max: number) =>
  z
    .string()
    .regex(/^\d{1,3}(\.\d{1,2})?$/, "A number like 14 or 2.5")
    .refine((value) => Number(value) <= max, `At most ${String(max)}%`);
const source = z.string().trim().min(3, "The notice or document it comes from").max(300);

export const ruleChangeSchema = (kind: "percent" | "fixed") =>
  z
    .object({
      amount: kind === "percent" ? percent(100) : z.string().regex(/^\d{1,7}$/, "Whole rupees"),
      effectiveFrom: z.iso.date("Pick the date it starts"),
      ends: z.enum(["same", "never", "date"]),
      effectiveUntil: z.string(),
      issuingAuthority: z.string().trim().min(3, "Who published it").max(200),
      sourceReference: source,
      notes: z.string().trim().max(500),
    })
    .refine((rule) => rule.ends !== "date" || rule.effectiveUntil > rule.effectiveFrom, {
      path: ["effectiveUntil"],
      error: "A date after it starts",
    });
export type RuleChangeValues = z.infer<ReturnType<typeof ruleChangeSchema>>;

export const insuranceSchema = z
  .object({
    lowPercent: percent(20),
    highPercent: percent(20),
    effectiveFrom: z.iso.date("Pick the date it starts"),
    source,
  })
  .refine((band) => Number(band.lowPercent) <= Number(band.highPercent), {
    path: ["highPercent"],
    error: "Not below the low end",
  });
export type InsuranceValues = z.infer<typeof insuranceSchema>;

export const stateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Two letters, like KA"),
    name: z.string().trim().min(2, "The state’s name").max(60),
    lowPercent: percent(20),
    highPercent: percent(20),
    source,
  })
  .refine((state) => Number(state.lowPercent) <= Number(state.highPercent), {
    path: ["highPercent"],
    error: "Not below the low end",
  });
export type StateValues = z.infer<typeof stateSchema>;
