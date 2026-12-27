import type { FairPriceInput } from "../pricing/pricing.types";
import { liveApi } from "../session";
import type { QuoteCheck } from "./quote-audit.types";

/** A quote before the API has said what is fair for it: which purchase it is for, and no amounts. */
export function blankQuote(purchase: FairPriceInput): QuoteCheck {
  const nothing = { fixedTotal: 0, fairLow: 0, fairHigh: 0, insuranceLow: 0, insuranceHigh: 0 };
  const variant = {
    ...{ id: purchase.variantId, brand: "", model: "", variant: "", name: "", exShowroom: 0 },
  };
  return { lines: [], fair: { ...purchase, ...nothing, variant, lines: [], sourceNote: "" } };
}

/** The starting quote for a car and purchase: every charge at its fair amount. */
export async function getQuoteTemplate(input: FairPriceInput): Promise<QuoteCheck> {
  const fair = await liveApi.getFairPrice(input);
  return { lines: fair.lines, fair };
}

/** The line-by-line audit, with the server's fair price and verdicts. */
export async function auditQuote(quote: QuoteCheck): Promise<QuoteCheck> {
  return liveApi.auditQuote(quote);
}
