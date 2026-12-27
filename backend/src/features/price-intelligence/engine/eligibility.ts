/** ENGINE (pure): what counts, and what one source says. */
import { payableOf, type Charge } from "../../../shared/domain/benefits.js";
import { insurancePackage } from "../../../shared/domain/insurance-package.js";
import type { MarketRecord } from "../../../shared/domain/market-source.js";
import type { Counted, Observation, Origin, Quality, QuoteMatch } from "../models/market.model.js";
import { unconditionalCash } from "./discount.js";

/** Whether every charge a buyer pays is there; null = we can't tell (no price for that day). */
export type Completeness = boolean | null;

export function qualityOf(
  record: Pick<MarketRecord, "status">,
  complete: Completeness,
  excluded: boolean,
): Quality {
  if (record.status !== "approved") return record.status;
  if (excluded) return "excluded";
  if (complete === null) return "unpriced";
  return complete ? "eligible" : "incomplete";
}

/** The charges that cost something: a line at ₹0 is the same package as no line. */
const packageOf = (charges: readonly Charge[]) =>
  charges
    .filter((charge) => charge.amount > 0)
    .map((charge) => charge.code)
    .sort()
    .join();

/**
 * A quote is only held against a dealer for the same package. One written after the purchase says
 * nothing about it.
 */
export function matchQuote({ charges, quote, observedOn }: MarketRecord): QuoteMatch | null {
  if (!quote) return null;
  if (!quote.confirmed) return "unconfirmed_quote";
  if (quote.quotedOn > observedOn) return "later_quote";
  return packageOf(quote.charges) === packageOf(charges) ? "matched" : "changed_package";
}

export function observe(
  record: MarketRecord,
  complete: Completeness,
  excluded: boolean,
  origin: Origin,
): Observation {
  const { sourceType, sourceId, version, showroomId, variantId, ownerType } = record;
  // A buyer who takes their contribution back takes the amounts back too.
  if (sourceType === "purchase_report" && record.status === "withdrawn") {
    return {
      ...{ sourceType, sourceId, version, ...origin, showroomId, variantId, ownerType },
      ...{ paymentMode: record.paymentMode, observedOn: record.observedOn, quality: "withdrawn" },
      ...{ payablePaise: null, cashDiscountPaise: null, benefits: [], waitingDays: null },
      ...{ deliveryDays: null, insurancePaise: null, insurancePackage: null },
      ...{ quotedPaise: null, quoteMatch: null },
    };
  }
  return {
    ...{ sourceType, sourceId, version, ...origin, showroomId, variantId, ownerType },
    paymentMode: record.paymentMode,
    observedOn: record.observedOn,
    quality: qualityOf(record, complete, excluded),
    payablePaise: payableOf(record.charges, record.benefits),
    cashDiscountPaise: unconditionalCash(record.benefits),
    benefits: record.benefits.map(({ kind, value, conditions }) => ({
      ...{ kind, valuePaise: value, conditional: conditions !== null },
    })),
    waitingDays: record.waitingDays,
    deliveryDays: record.deliveryDays,
    insurancePaise: record.charges.find(({ code }) => code === "insurance")?.amount ?? null,
    insurancePackage: record.insurance && insurancePackage(record.insurance),
    quotedPaise: record.quote && payableOf(record.quote.charges, record.quote.benefits),
    quoteMatch: matchQuote(record),
  };
}

/** Newer first: by the day it was collected, then by its id, which only ever goes up. */
export const newestFirst = (a: Counted, b: Counted): number =>
  b.observedOn.localeCompare(a.observedOn) ||
  b.sourceId.length - a.sourceId.length ||
  b.sourceId.localeCompare(a.sourceId);

/** One quote for each dealer: the latest. Quoting often, or having many showrooms, counts no more. */
export function latestPerDealer(observations: readonly Counted[]): Counted[] {
  const latest = new Map<string, Counted>();
  for (const one of [...observations].sort(newestFirst)) {
    if (!latest.has(one.dealer)) latest.set(one.dealer, one);
  }
  return [...latest.values()];
}
