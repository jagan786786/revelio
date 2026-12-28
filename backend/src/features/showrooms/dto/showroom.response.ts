/**
 * DTO (out): showrooms as JSON. Money in integer paise (fields ending in `Paise`).
 */
import type { OfferRecordWithState } from "../services/offer-record.service.js";
import type {
  OfferAdjustment,
  OfferBenefit,
  OfferEvaluation,
  RankedOffer,
  Showroom,
  ShowroomComparison,
  ShowroomNearby,
  ShowroomOffer,
  ShowroomPrices,
} from "../models/showroom.model.js";

export function toShowroomJson(showroom: Showroom) {
  return {
    id: showroom.id,
    name: showroom.name,
    brand: showroom.brand,
    address: showroom.address,
    area: showroom.area,
    pincode: showroom.pincode,
    location: showroom.location,
    openingHours: showroom.openingHours,
    contact: showroom.contact,
  };
}

function toBenefitJson(benefit: OfferBenefit) {
  return {
    kind: benefit.kind,
    description: benefit.description,
    valuePaise: benefit.value,
    conditions: benefit.conditions,
  };
}

export function toOfferJson(offer: ShowroomOffer) {
  return {
    id: offer.id,
    variantId: offer.variantId,
    /** Who the showroom made it for. */
    ownerType: offer.ownerType,
    validFrom: offer.validFrom,
    validUntil: offer.validUntil,
    waitingDays: offer.waitingDays,
    source: offer.source,
    collectedOn: offer.collectedOn,
    charges: offer.charges.map((charge) => ({ code: charge.code, amountPaise: charge.amount })),
    benefits: offer.benefits.map(toBenefitJson),
    insurance: offer.insurance,
  };
}

/** An admin's view: with the showroom, notes, and where this version stands today. */
export function toOfferRecordJson(record: OfferRecordWithState) {
  return {
    ...toOfferJson(record),
    showroomId: record.showroomId,
    showroomName: record.showroomName,
    variantName: record.variantName,
    notes: record.notes,
    state: record.state,
    age: record.age,
    version: record.version,
    review: record.review,
    visibility: record.visibility,
    shownUntil: record.shownUntil,
    replacesId: record.replacesId,
    createdAt: record.createdAt,
    withdrawnAt: record.withdrawnAt,
    withdrawnReason: record.withdrawnReason,
  };
}

const toPricingJson = (e: OfferEvaluation) => ({
  pricing: {
    quotedPaise: e.quoted,
    cashDiscountPaise: e.cashDiscount,
    payablePaise: e.payable,
    includedValuePaise: e.includedValue,
    valuePricePaise: e.valuePrice,
    overchargePaise: e.overcharge,
    refusablePaise: e.refusable,
  },
  conditionalSavings: e.conditionalSavings.map(toBenefitJson),
  reasons: e.reasons,
  complete: e.complete,
  missingCharges: e.missingCharges,
  confidence: e.confidence,
  daysSinceCollected: e.daysSinceCollected,
});

/** The quote was for another kind of buyer: what `pricing` has instead of `offer.charges`. */
const toAdjustmentJson = (adjustment: OfferAdjustment | null) =>
  adjustment && {
    quotedFor: adjustment.quotedFor,
    lines: adjustment.lines.map((line) => ({
      code: line.code,
      label: line.label,
      quotedPaise: line.quoted,
      amountPaise: line.amount,
    })),
  };

function toRankedJson(entry: RankedOffer, rank: number) {
  return {
    rank,
    badges: entry.badges,
    showroom: toShowroomJson(entry.showroom),
    distanceKm: entry.distanceKm,
    offer: toOfferJson(entry.offer),
    adjustment: toAdjustmentJson(entry.adjustment),
    ...toPricingJson(entry.evaluation),
    history: entry.history.map((point) => ({
      validFrom: point.validFrom,
      payablePaise: point.payable,
    })),
  };
}

export function toPricesJson({ showroom, distanceKm, asOf, prices }: ShowroomPrices) {
  return {
    asOf,
    showroom: toShowroomJson(showroom),
    distanceKm,
    data: prices.map(({ offer, adjustment, evaluation, fair }) => ({
      offer: toOfferJson(offer),
      adjustment: toAdjustmentJson(adjustment),
      ...toPricingJson(evaluation),
      fair: { lowPaise: fair.low, highPaise: fair.high },
    })),
  };
}

export const toNearbyJson = (nearby: ShowroomNearby[]) => ({
  data: nearby.map(({ showroom, ...entry }) => ({ showroom: toShowroomJson(showroom), ...entry })),
});

export function toComparisonJson(comparison: ShowroomComparison) {
  return {
    variantId: comparison.variantId,
    asOf: comparison.asOf,
    origin: comparison.origin,
    radiusKm: comparison.radiusKm,
    sort: comparison.ranking,
    /** Showrooms that matched; the list holds the best `showrooms.length` of them. */
    total: comparison.total,
    /** Over every complete quote that matched, listed or not; null when none is complete. */
    priceRange:
      comparison.extremes.lowestPayable === null || comparison.extremes.highestPayable === null
        ? null
        : {
            completeQuotes: comparison.extremes.completeOffers,
            lowestPaise: comparison.extremes.lowestPayable,
            highestPaise: comparison.extremes.highestPayable,
          },
    currency: "INR",
    fair: {
      fixedTotalPaise: comparison.fair.fixedTotal,
      onRoadLowPaise: comparison.fair.onRoadLow,
      onRoadHighPaise: comparison.fair.onRoadHigh,
    },
    showrooms: comparison.offers.map((entry, index) => toRankedJson(entry, index + 1)),
  };
}
