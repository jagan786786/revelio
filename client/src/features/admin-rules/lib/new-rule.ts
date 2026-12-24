import { z } from "zod";

import { addDays, todayInIndia } from "@/lib/dates";
import { FUELS, OWNER_TYPES, type NewTaxRule } from "@/services/fairquote";

/** A select has no "nothing" value of its own. */
export const ANY = "any";
const rupees = z.string().regex(/^\d{0,9}$/, "Whole rupees");

export const newRuleSchema = z
  .object({
    stateCode: z.string().min(1, "Choose the state"),
    component: z.string().min(1, "Choose the charge"),
    kind: z.enum(["percent", "fixed"]),
    amount: z.string().min(1, "The rate or amount"),
    ownerType: z.enum([ANY, ...OWNER_TYPES]),
    fuel: z.enum([ANY, ...FUELS]),
    paymentMode: z.enum([ANY, "cash", "loan"]),
    priceMin: rupees,
    priceMax: rupees,
    effectiveFrom: z.iso.date("Pick the date it starts"),
    effectiveUntil: z.union([z.literal(""), z.iso.date()]),
    issuingAuthority: z.string().trim().min(3, "Who published it").max(200),
    sourceReference: z.string().trim().min(3, "The notice or document it comes from").max(300),
    notes: z.string().trim().max(500),
    isException: z.enum(["no", "yes"]),
  })
  .refine(
    ({ kind, amount }) =>
      kind === "percent"
        ? /^\d{1,3}(\.\d{1,2})?$/.test(amount) && Number(amount) <= 100
        : /^\d{1,7}$/.test(amount),
    { path: ["amount"], error: "A rate like 14 or 2.5, or whole rupees" },
  )
  .refine((rule) => rule.priceMax === "" || Number(rule.priceMax) > Number(rule.priceMin), {
    path: ["priceMax"],
    error: "Above the lowest price",
  })
  .refine((rule) => rule.effectiveUntil === "" || rule.effectiveUntil > rule.effectiveFrom, {
    path: ["effectiveUntil"],
    error: "A date after it starts",
  });
export type NewRuleValues = z.infer<typeof newRuleSchema>;

export const blankRule = (): NewRuleValues => ({
  stateCode: "",
  component: "road_tax",
  kind: "percent",
  amount: "",
  ownerType: ANY,
  fuel: ANY,
  paymentMode: ANY,
  priceMin: "",
  priceMax: "",
  effectiveFrom: addDays(todayInIndia(), 1),
  effectiveUntil: "",
  issuingAuthority: "",
  sourceReference: "",
  notes: "",
  isException: "no",
});

const orNull = (value: string) => (value === ANY || value === "" ? null : value);

export function toNewRule(values: NewRuleValues): NewTaxRule {
  const fuel = orNull(values.fuel);
  return {
    jurisdiction:
      values.stateCode === "IN"
        ? { level: "country", code: "IN" }
        : { level: "state", code: values.stateCode },
    component: values.component,
    charge:
      values.kind === "percent"
        ? { kind: "percent", percent: Number(values.amount) }
        : { kind: "fixed", rupees: Number(values.amount) },
    conditions: {
      priceMinRupees: Number(values.priceMin),
      priceMaxRupees: values.priceMax === "" ? null : Number(values.priceMax),
      fuels: fuel === null ? null : [fuel],
      ownerType: orNull(values.ownerType),
      paymentMode: orNull(values.paymentMode),
    },
    effectiveFrom: values.effectiveFrom,
    effectiveUntil: orNull(values.effectiveUntil),
    issuingAuthority: values.issuingAuthority,
    sourceReference: values.sourceReference,
    notes: orNull(values.notes),
    isException: values.isException === "yes",
  };
}
