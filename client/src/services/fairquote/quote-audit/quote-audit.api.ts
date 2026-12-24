import type { ApiRequest } from "../http/request";
import type { ApiFairPrice } from "../pricing/pricing.api";
import { toAuditCode, toAuditedQuote } from "./quote-audit.mapper";
import type { QuoteCheck } from "./quote-audit.types";

/** The API's audit, as JSON (money in paise). */
export type ApiQuoteAudit = {
  lines: { code: string; overchargePaise: number }[];
  /** The fair price the lines were checked against, whole. */
  fairPrice: ApiFairPrice;
};

export function createQuoteAuditApi(request: ApiRequest) {
  return {
    /**
     * Sends the buyer's quote for the server's line-by-line audit. Everything but the dealer's
     * amounts comes from the answer (fair range, lines, verdicts, date), so a price that changed
     * since the page loaded can't leave half of the old one on screen.
     */
    async auditQuote(quote: QuoteCheck): Promise<QuoteCheck> {
      const audited = quote.lines.filter((line) => toAuditCode(line.id) !== null);
      const body = await request<ApiQuoteAudit>("/v1/quote-audits", {
        variantId: quote.fair.variantId,
        pincode: quote.fair.pincode,
        ownerType: quote.fair.ownerType,
        paymentMode: quote.fair.payment,
        lines: audited.map((line) => ({
          code: toAuditCode(line.id),
          amountPaise: Math.round(line.dealerAmount * 100),
        })),
      });
      return toAuditedQuote(body, quote);
    },
  };
}
