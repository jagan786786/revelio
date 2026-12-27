import { z } from "zod";

import { todayInIndia } from "@/lib/dates";
import {
  DISCOUNT_KINDS,
  OFFER_CHARGE_CODES,
  type DiscountKind,
  type NewPurchaseReport,
} from "@/services/fairquote";
import type { StartingPoint } from "./from-quote";

const rupees = z
  .string()
  .trim()
  .regex(/^\d{1,9}$/, "Whole rupees, digits only");
const optionalRupees = z.union([z.literal(""), rupees]);
const pastDay = z.iso
  .date("Pick the date")
  .refine((day) => day <= todayInIndia(), "Not in the future");
const optionalDay = z.union([z.literal(""), pastDay]);

/** What a buyer paid. The API makes the same checks. */
export const purchaseSchema = z
  .object({
    /** "private" stands for the showroom of a private offer, which isn't asked. */
    showroomId: z.string().min(1, "Choose the showroom"),
    charges: z.array(z.object({ code: z.enum(OFFER_CHARGE_CODES), amount: rupees })).min(1),
    cash: optionalRupees,
    exchange: optionalRupees,
    corporate: optionalRupees,
    boughtOn: pastDay,
    bookedOn: optionalDay,
    deliveredOn: optionalDay,
    evidenceRef: z.string().trim().min(3, "Which paper shows these amounts?").max(500),
    consent: z.literal(true, "We need your yes to use these amounts"),
  })
  .superRefine((values, context) => {
    const issue = (path: (string | number)[], message: string) =>
      context.addIssue({ code: "custom", path, message });
    const codes = values.charges.map((charge) => charge.code);
    codes.forEach((code, index) => {
      if (codes.indexOf(code) !== index) issue(["charges", index, "code"], "Each charge once");
    });
    const { bookedOn, deliveredOn } = values;
    if (bookedOn && deliveredOn && deliveredOn < bookedOn) {
      issue(["deliveredOn"], "Not before the booking");
    }
    const total = values.charges.reduce((sum, charge) => sum + Number(charge.amount), 0);
    const off = DISCOUNT_KINDS.reduce((sum, kind) => sum + Number(values[kind]), 0);
    if (off >= total) issue(["cash"], "The discounts are more than the charges");
  });
export type PurchaseValues = z.input<typeof purchaseSchema>;
export type PurchaseOutput = z.output<typeof purchaseSchema>;

const PRIVATE = "private";
const text = (amount: number | undefined) => (amount ? String(amount) : "");

export const startingValues = (start: StartingPoint): PurchaseValues => ({
  showroomId: start.showroomName === null ? "" : PRIVATE,
  charges: start.charges.map(({ code, amount }) => ({ code, amount: String(amount) })),
  cash: text(start.discounts.cash),
  exchange: text(start.discounts.exchange),
  corporate: text(start.discounts.corporate),
  boughtOn: "",
  bookedOn: "",
  deliveredOn: "",
  evidenceRef: "",
  // Never ticked for them.
  consent: false as unknown as true,
});

export function toReport(start: StartingPoint, values: PurchaseOutput): NewPurchaseReport {
  const amountOf = (kind: DiscountKind) => Number(values[kind]);
  return {
    quote: start.quote,
    showroomId: values.showroomId === PRIVATE ? null : values.showroomId,
    lines: values.charges.map(({ code, amount }) => ({ code, amount: Number(amount) })),
    discounts: DISCOUNT_KINDS.filter((kind) => amountOf(kind) > 0).map((kind) => ({
      kind,
      amount: amountOf(kind),
    })),
    boughtOn: values.boughtOn,
    bookedOn: values.bookedOn || null,
    deliveredOn: values.deliveredOn || null,
    evidenceRef: values.evidenceRef,
  };
}
