import {
  OFFER_CHARGE_CODES,
  type AcceptedQuote,
  type DiscountKind,
  type OfferChargeCode,
  type QuoteRequest,
  type SavedQuote,
} from "@/services/fairquote";

/** The quote they accepted, as a start for what they paid. Rupees. */
export type StartingPoint = {
  quote: AcceptedQuote;
  variantId: string;
  variantName: string;
  /** Null: they say which one. */
  showroomName: string | null;
  charges: { code: OfferChargeCode; amount: number }[];
  discounts: Partial<Record<DiscountKind, number>>;
};

/** "road-tax" and "road_tax" are the same charge. */
const chargeCode = (lineId: string) => {
  const code = lineId.replaceAll("-", "_");
  return OFFER_CHARGE_CODES.find((one) => one === code) ?? null;
};

export function fromSavedQuote(quote: SavedQuote): StartingPoint {
  return {
    quote: { type: "saved_quote", quoteId: quote.id, version: quote.version },
    variantId: quote.check.fair.variantId,
    variantName: quote.variantName,
    showroomName: null,
    charges: quote.check.lines.flatMap(({ id, dealerAmount }) => {
      const code = chargeCode(id);
      return code && dealerAmount > 0 ? [{ code, amount: dealerAmount }] : [];
    }),
    discounts: Object.fromEntries(
      quote.details.discounts.filter((one) => one.applies).map((one) => [one.kind, one.amount]),
    ),
  };
}

const DISCOUNT_OF = {
  cash_discount: "cash",
  exchange_bonus: "exchange",
  corporate_discount: "corporate",
} as const;

/** Null when no price was chosen on it: there is nothing they accepted. */
export function fromQuoteRequest(request: QuoteRequest): StartingPoint | null {
  const { chosen } = request;
  const branch = request.branches.find((one) => one.id === chosen?.responseId);
  const version = branch?.versions.find((one) => one.version === chosen?.version);
  if (!branch || !version) return null;
  const discounts: StartingPoint["discounts"] = {};
  for (const { kind, value } of version.benefits) {
    if (!(kind in DISCOUNT_OF) || value === 0) continue;
    const discount = DISCOUNT_OF[kind as keyof typeof DISCOUNT_OF];
    discounts[discount] = (discounts[discount] ?? 0) + value;
  }
  return {
    quote: { type: "private_offer", requestId: request.id },
    variantId: request.variantId,
    variantName: request.variantName,
    showroomName: branch.showroomName,
    charges: version.charges.filter((charge) => charge.amount > 0),
    discounts,
  };
}
