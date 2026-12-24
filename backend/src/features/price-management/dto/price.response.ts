import type { PriceRecordWithState } from "../services/price-record.service.js";
import type { PublishedExShowroomPrice } from "../models/price.model.js";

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
