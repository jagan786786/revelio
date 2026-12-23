/**
 * MAPPER: domain models → JSON response bodies. The only place that decides field names
 * on the wire.
 *
 * JSON uses camelCase and carries money as integer paise in fields ending in `Paise`, so
 * the unit is never ambiguous and no float ever crosses the wire.
 */
import type { PriceRecordWithState } from "../services/price-record.service.js";
import type { FairPrice, Variant, PublishedExShowroomPrice } from "../models/fair-price.model.js";

const DISCLAIMER =
  "Statutory charges are calculated from published rules. Insurance is a market range. " +
  "Confirm the final itemised proforma with the dealer.";

export function toVariantJson(variant: Variant) {
  return {
    id: variant.id,
    brand: variant.brand,
    model: variant.model,
    name: variant.name,
    displayName: `${variant.brand} ${variant.model} ${variant.name}`,
    fuel: variant.fuel,
    transmission: variant.transmission,
  };
}

export function toFairPriceJson(result: FairPrice) {
  return {
    variant: toVariantJson(result.variant),
    location: result.location,
    asOf: result.asOf,
    ownerType: result.ownerType,
    paymentMode: result.paymentMode,
    currency: "INR",
    fixed: {
      lines: result.fixedLines.map((line) => ({
        component: line.component,
        label: line.label,
        amountPaise: line.amount,
        basis: line.basis,
        source: line.source,
        ruleId: line.ruleId,
      })),
      totalPaise: result.fixedTotal,
    },
    insurance: {
      lowPaise: result.insurance.low,
      highPaise: result.insurance.high,
      source: result.insurance.source,
    },
    onRoad: { lowPaise: result.onRoad.low, highPaise: result.onRoad.high },
    disclaimer: DISCLAIMER,
  };
}

export function toPriceRecordJson({ amount, ...record }: PriceRecordWithState) {
  return { ...record, amountPaise: amount };
}

export function toPublishedPriceJson(published: PublishedExShowroomPrice) {
  return {
    id: published.id,
    variantId: published.variantId,
    stateCode: published.stateCode,
    amountPaise: published.amount,
    validFrom: published.validFrom,
    supersededId: published.supersededId,
  };
}
