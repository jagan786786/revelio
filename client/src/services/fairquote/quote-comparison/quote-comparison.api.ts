import { toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import type { DiscountKind } from "../saved-quotes/saved-quotes.types";
import type { ExclusionReason, QuoteComparison, QuotePick } from "./quote-comparison.types";

type ApiComparedQuote = QuotePick & {
  name: string;
  variantId: string;
  variantName: string;
  dealerName: string | null;
  pincode: string;
  ownerType: FairPriceInput["ownerType"];
  paymentMode: FairPriceInput["payment"];
  quotedOn: string;
  expiresOn: string | null;
  chargesPaise: number;
  discountPaise: number;
  conditional: { kind: DiscountKind; amountPaise: number }[];
  payablePaise: number;
  excluded: ExclusionReason[];
  rank: number | null;
  morePaise: number | null;
};
export type ApiQuoteComparison = {
  quotes: ApiComparedQuote[];
  rows: { code: string; label: string; amountsPaise: (number | null)[]; differs: boolean }[];
};

const orNull = (amount: number | null) => (amount === null ? null : toRupees(amount));

export const toQuoteComparison = (api: ApiQuoteComparison): QuoteComparison => ({
  quotes: api.quotes.map((quote) => ({
    quoteId: quote.quoteId,
    version: quote.version,
    name: quote.name,
    variantId: quote.variantId,
    variantName: quote.variantName,
    dealerName: quote.dealerName,
    pincode: quote.pincode,
    ownerType: quote.ownerType,
    payment: quote.paymentMode,
    quotedOn: quote.quotedOn,
    expiresOn: quote.expiresOn,
    charges: toRupees(quote.chargesPaise),
    discount: toRupees(quote.discountPaise),
    conditional: quote.conditional.map(({ kind, amountPaise }) => ({
      kind,
      amount: toRupees(amountPaise),
    })),
    payable: toRupees(quote.payablePaise),
    excluded: quote.excluded,
    rank: quote.rank,
    more: orNull(quote.morePaise),
  })),
  rows: api.rows.map(({ code, label, amountsPaise, differs }) => ({
    code,
    label,
    amounts: amountsPaise.map(orNull),
    differs,
  })),
});

export function createQuoteComparisonApi(request: ApiRequest) {
  return {
    /** Two to four of the buyer's own saved versions, side by side. */
    async compareQuotes(quotes: QuotePick[]): Promise<QuoteComparison> {
      return toQuoteComparison(
        await request<ApiQuoteComparison>("/v1/quote-comparisons", { quotes }),
      );
    },
  };
}
