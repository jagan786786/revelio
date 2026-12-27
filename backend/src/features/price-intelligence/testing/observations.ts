/** Observations for tests: a quote for the Thar at one showroom, with whatever the test is about. */
import type { Counted } from "../models/market.model.js";

export const LAKH = 1_00_000_00;

let nextId = 1;
export const counted = (over: Partial<Counted> = {}): Counted => {
  const id = nextId++;
  const showroomId = over.showroomId ?? `showroom-${String(id)}`;
  return {
    ...{ sourceType: "showroom_offer", sourceId: String(id), city: "TG-Hyderabad" },
    ...{ variantId: "thar-lx-4wd-at", ownerType: "individual", paymentMode: "cash" },
    ...{ observedOn: "2026-12-10", payablePaise: 10 * LAKH, cashDiscountPaise: null },
    ...{ waitingDays: null, deliveryDays: null, insurancePaise: null, insurancePackage: null },
    ...{ showroomId, dealer: `showroom:${showroomId}` },
    ...over,
  };
};
