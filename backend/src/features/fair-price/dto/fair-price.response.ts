/**
 * MAPPER: domain models → JSON response bodies. The only place that decides field names
 * on the wire.
 *
 * JSON uses camelCase and carries money as integer paise in fields ending in `Paise`, so
 * the unit is never ambiguous and no float ever crosses the wire.
 */

import type { BudgetMatches, CarsOnSale, FairPrice } from "../models/fair-price.model.js";

const DISCLAIMER =
  "Statutory charges are calculated from published rules. Insurance is a market range. " +
  "Confirm the final itemised proforma with the dealer.";

import { toVariantJson } from "../../../shared/http/variant.response.js";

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

export function toCarsJson({ asOf, location, cars }: CarsOnSale) {
  return {
    asOf,
    location,
    data: cars.map(({ variant, exShowroom, onRoad, priceFrom, details, photo }) => ({
      variant: toVariantJson(variant),
      exShowroomPaise: exShowroom,
      onRoad: { lowPaise: onRoad.low, highPaise: onRoad.high },
      priceFrom,
      details,
      photo,
    })),
  };
}

export function toBudgetJson({ asOf, matches }: BudgetMatches) {
  return {
    asOf,
    data: matches.map(({ variant, onRoad, fit, priceFrom }) => ({
      variant: toVariantJson(variant),
      onRoad: { lowPaise: onRoad.low, highPaise: onRoad.high },
      fit,
      priceFrom,
    })),
  };
}
