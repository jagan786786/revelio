import { defaultVariantId } from "../demo/demo-data";
import { calculateFairPrice } from "../demo/demo-pricing";
import type { FairPriceInput, Purchase } from "../pricing/pricing.types";
import { liveApi } from "../session";
import type { QuoteCheck } from "./quote-audit.types";

/**
 * A quote for the chosen car, pre-filled with typical Hyderabad dealer amounts. The buyer
 * replaces them with the numbers on their own dealer's paper before comparing.
 */
export function getQuoteForVariant(
  variantId: string = defaultVariantId,
  purchase: Partial<Purchase> = {},
): QuoteCheck {
  const fair = calculateFairPrice({ ...purchase, variantId });
  return { lines: fair.lines, fair };
}

/**
 * The starting quote for a car and purchase: the API's fair price when live, so the
 * red-as-you-type check matches the audit; otherwise the demo quote.
 */
export async function getQuoteTemplate(input: FairPriceInput): Promise<QuoteCheck> {
  if (!liveApi) return getQuoteForVariant(input.variantId, input);
  const fair = await liveApi.getFairPrice(input);
  return { lines: fair.lines, fair };
}

/**
 * The line-by-line audit: the server's fair price and verdicts when the API is live. The demo quote
 * already carries fair amounts from the same rules, so it is returned as it is.
 */
export async function auditQuote(quote: QuoteCheck): Promise<QuoteCheck> {
  return liveApi ? liveApi.auditQuote(quote) : quote;
}

/** The sample quote used on the home page and in the demo negotiation pack. */
export const getSampleQuote = (): QuoteCheck => getQuoteForVariant(defaultVariantId);
