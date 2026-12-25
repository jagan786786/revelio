import { z } from "zod";

import { todayInIndia } from "@/lib/dates";
import type { QuoteCheck, QuoteDetails, SavedQuote } from "@/services/fairquote";

const amount = z
  .string()
  .trim()
  .regex(/^\d{0,9}$/, "Whole rupees only");

/** What the buyer adds to an audited quote to keep it. */
export const quoteDetailsSchema = z
  .object({
    name: z.string().trim().min(1, "Give it a name").max(80, "80 characters at most"),
    dealerName: z.string().trim().max(120, "120 characters at most"),
    quotedOn: z.iso.date("Enter the date on the quote"),
    expiresOn: z.union([z.literal(""), z.iso.date("Enter a date")]),
    cash: amount,
    exchange: amount,
    exchangeApplies: z.boolean(),
    corporate: amount,
    corporateApplies: z.boolean(),
    listedLines: z.array(z.string()).min(1, "Tick at least one charge"),
  })
  .refine((quote) => quote.quotedOn <= todayInIndia(), {
    path: ["quotedOn"],
    error: "This is in the future",
  })
  .refine((quote) => quote.expiresOn === "" || quote.expiresOn >= quote.quotedOn, {
    path: ["expiresOn"],
    error: "This is before the date of the quote",
  });
export type QuoteDetailsValues = z.infer<typeof quoteDetailsSchema>;

/** Lines that can be on the paper: whatever has an amount, or should have one. */
export const listableLines = ({ lines }: QuoteCheck) =>
  lines.filter((line) => line.dealerAmount > 0 || line.fairAmount > 0);

/** `revising`: starts from what the version before said. */
export function startingValues(check: QuoteCheck, revising?: SavedQuote): QuoteDetailsValues {
  const before = revising?.details;
  const discount = (kind: "cash" | "exchange" | "corporate") =>
    before?.discounts.find((one) => one.kind === kind);
  const text = (value: number | undefined) => (value ? String(value) : "");
  return {
    name: before?.name ?? "",
    dealerName: before?.dealerName ?? "",
    quotedOn: before?.quotedOn ?? todayInIndia(),
    expiresOn: before?.expiresOn ?? "",
    cash: text(discount("cash")?.amount),
    exchange: text(discount("exchange")?.amount),
    exchangeApplies: discount("exchange")?.applies ?? false,
    corporate: text(discount("corporate")?.amount),
    corporateApplies: discount("corporate")?.applies ?? false,
    // One the paper listed at ₹0 stays listed.
    listedLines: listableLines(check)
      .filter((line) => line.dealerAmount > 0 || before?.listedLines.includes(line.id))
      .map((line) => line.id),
  };
}

export function toDetails(values: QuoteDetailsValues): QuoteDetails {
  const discounts = [
    { kind: "cash" as const, amount: Number(values.cash), applies: true },
    { kind: "exchange" as const, amount: Number(values.exchange), applies: values.exchangeApplies },
    {
      kind: "corporate" as const,
      amount: Number(values.corporate),
      applies: values.corporateApplies,
    },
  ];
  return {
    name: values.name,
    dealerName: values.dealerName || null,
    quotedOn: values.quotedOn,
    expiresOn: values.expiresOn || null,
    discounts: discounts.filter((discount) => discount.amount > 0),
    listedLines: values.listedLines,
  };
}
