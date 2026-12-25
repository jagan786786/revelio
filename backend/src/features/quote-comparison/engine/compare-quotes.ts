/**
 * ENGINE (pure): lines up quotes charge by charge, and ranks those that can be compared: complete,
 * still valid, and for the same car, place, buyer and payment as the first.
 */
import { LINE_CODES } from "../../../shared/domain/charge-lines.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  ComparableQuote,
  ComparedQuote,
  ComparisonRow,
  ExclusionReason,
  QuoteComparison,
} from "../models/quote-comparison.model.js";

export function compareQuotes(quotes: readonly ComparableQuote[], today: IsoDate): QuoteComparison {
  const first = quotes[0];
  if (!first) throw new Error("nothing to compare");
  const excluded = quotes.map((quote) => reasons(quote, first, today));
  const ranked = quotes.filter((_, index) => excluded[index]?.length === 0);
  const totals = ranked.map((quote) => quote.payablePaise);
  const lowest = Math.min(...totals);

  return {
    asOf: today,
    quotes: quotes.map((quote, index): ComparedQuote => {
      const { lines, discounts, missing: _missing, ...about } = quote;
      const out = excluded[index] ?? [];
      const applied = discounts.filter((discount) => discount.applies);
      return {
        ...about,
        chargesPaise: sum(lines),
        discountPaise: sum(applied),
        conditional: discounts
          .filter((discount) => !discount.applies)
          .map(({ kind, amountPaise }) => ({ kind, amountPaise })),
        excluded: out,
        rank: out.length > 0 ? null : 1 + totals.filter((t) => t < quote.payablePaise).length,
        morePaise: out.length > 0 ? null : quote.payablePaise - lowest,
      };
    }),
    rows: alignRows(quotes),
  };
}

function reasons(quote: ComparableQuote, first: ComparableQuote, today: IsoDate) {
  const found: ExclusionReason[] = [];
  if (quote.variantId !== first.variantId) found.push({ code: "different_car" });
  if (quote.pincode !== first.pincode) found.push({ code: "different_pincode" });
  if (quote.ownerType !== first.ownerType) found.push({ code: "different_owner" });
  if (quote.paymentMode !== first.paymentMode) found.push({ code: "different_payment" });
  if (quote.missing.length > 0) {
    found.push({ code: "missing_charges", charges: quote.missing.map((charge) => charge.label) });
  }
  // Valid through its last day.
  if (quote.expiresOn !== null && quote.expiresOn < today) {
    found.push({ code: "expired", on: quote.expiresOn });
  }
  return found;
}

/** One row per charge that is on a quote, or that one of them leaves out, in a proforma's order. */
function alignRows(quotes: readonly ComparableQuote[]): ComparisonRow[] {
  return LINE_CODES.flatMap((code): ComparisonRow[] => {
    const known = quotes.flatMap((quote) => [...quote.lines, ...quote.missing]);
    const label = known.find((line) => line.code === code)?.label;
    if (label === undefined) return [];
    const amountsPaise = quotes.map(
      (quote) => quote.lines.find((line) => line.code === code)?.amountPaise ?? null,
    );
    const there = amountsPaise.filter((amount) => amount !== null);
    return [{ code, label, amountsPaise, differs: new Set(there).size > 1 }];
  });
}

const sum = (items: readonly { amountPaise: number }[]) =>
  items.reduce((total, item) => total + item.amountPaise, 0);
