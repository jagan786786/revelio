/** What a showroom gives with a car, on a public quote or a private one. */
import { paise, sum, type Paise } from "../utils/money.js";

export const BENEFIT_KINDS = [
  "cash_discount",
  "exchange_bonus",
  "corporate_discount",
  "accessories",
  "extended_warranty",
  "free_service",
  "insurance_addon",
  "other",
] as const;
export type BenefitKind = (typeof BENEFIT_KINDS)[number];

/** Benefits that are money off the price; the rest are things included in it. */
export const MONEY_OFF_KINDS: readonly BenefitKind[] = [
  "cash_discount",
  "exchange_bonus",
  "corporate_discount",
];

export type Charge = { code: string; amount: Paise };

export type Benefit = {
  kind: BenefitKind;
  description: string;
  /** What the buyer would pay for it elsewhere (or the money off). */
  value: Paise;
  /** Who qualifies, if not everyone ("when you trade in a car"). */
  conditions: string | null;
};

/** What everyone pays: all the charges, less the money off that needs no condition. */
export function payableOf(charges: readonly Charge[], benefits: readonly Benefit[]): Paise {
  const off = benefits.filter((b) => b.conditions === null && MONEY_OFF_KINDS.includes(b.kind));
  return paise(sum(charges.map((c) => c.amount)) - sum(off.map((b) => b.value)));
}
