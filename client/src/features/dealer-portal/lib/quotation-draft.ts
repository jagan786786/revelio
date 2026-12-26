import {
  OFFER_CHARGE_CODES,
  REQUIRED_OFFER_CHARGES,
  type BenefitKind,
  type OfferChargeCode,
  type Quotation,
} from "@/services/fairquote";

/** The quotation form's state: every charge has a box, and ₹0 means it isn't charged. */
export type QuotationDraft = {
  amounts: Record<OfferChargeCode, number>;
  benefits: { kind: BenefitKind; description: string; value: number; conditions: string }[];
  /** Empty = not said. */
  waitingDays: string;
  validUntil: string;
};

const MONEY_OFF: readonly BenefitKind[] = ["cash_discount", "exchange_bonus", "corporate_discount"];

/** Starts from the version before, so a new price is one change and not twelve. */
export function draftFrom(earlier: Quotation | undefined, validUntil: string): QuotationDraft {
  const amountOf = (code: OfferChargeCode) =>
    earlier?.charges.find((charge) => charge.code === code)?.amount ?? 0;
  return {
    amounts: Object.fromEntries(
      OFFER_CHARGE_CODES.map((code) => [code, amountOf(code)]),
    ) as QuotationDraft["amounts"],
    benefits: (earlier?.benefits ?? []).map((b) => ({ ...b, conditions: b.conditions ?? "" })),
    waitingDays: earlier?.waitingDays == null ? "" : String(earlier.waitingDays),
    validUntil,
  };
}

/** What everyone pays, as it will be worked out by the server too. Only shown, never sent. */
export function payableOf({ amounts, benefits }: QuotationDraft): number {
  const total = Object.values(amounts).reduce((sum, amount) => sum + amount, 0);
  return benefits
    .filter((b) => b.conditions.trim() === "" && MONEY_OFF.includes(b.kind))
    .reduce((left, b) => left - b.value, total);
}

export function problemWith(draft: QuotationDraft): string | null {
  if (draft.amounts.ex_showroom <= 0) return "Enter the ex-showroom price.";
  if (draft.amounts.insurance <= 0) return "Enter the insurance.";
  if (draft.benefits.some((b) => b.description.trim().length < 2)) return "Describe each benefit.";
  if (draft.waitingDays !== "" && !/^\d{1,3}$/.test(draft.waitingDays)) {
    return "Waiting time is a number of days, or empty.";
  }
  if (!draft.validUntil) return "Say until when the price stands.";
  return payableOf(draft) < 0 ? "The discounts are more than the whole price." : null;
}

export const toQuotation = ({ amounts, benefits, ...draft }: QuotationDraft): Quotation => ({
  charges: OFFER_CHARGE_CODES.filter(
    (code) => amounts[code] > 0 || REQUIRED_OFFER_CHARGES.includes(code),
  ).map((code) => ({ code, amount: Math.round(amounts[code]) })),
  benefits: benefits.map((b) => ({
    kind: b.kind,
    description: b.description.trim(),
    value: Math.round(b.value),
    conditions: b.conditions.trim() || null,
  })),
  waitingDays: draft.waitingDays === "" ? null : Number(draft.waitingDays),
  validUntil: draft.validUntil,
});
