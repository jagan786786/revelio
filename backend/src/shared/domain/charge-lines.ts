/** The charges on a dealer's proforma, by code. Shared by everything that reads one. */

/** Charges fixed by the manufacturer or by law: the same at every showroom. */
export const FIXED_LINE_CODES = [
  "ex_showroom",
  "road_tax",
  "road_safety_cess",
  "registration",
  "hsrp",
  "smart_card",
  "tcs",
  "hypothecation",
] as const;
/** A market price with a fair range: the buyer can buy it elsewhere. */
export const RANGE_LINE_CODES = ["insurance"] as const;
/** Dealer add-ons: never required to buy the car, so their fair amount is ₹0. */
export const ADD_ON_LINE_CODES = ["accessories", "handling", "extended_warranty"] as const;

export const LINE_CODES = [...FIXED_LINE_CODES, ...RANGE_LINE_CODES, ...ADD_ON_LINE_CODES] as const;
export type LineCode = (typeof LINE_CODES)[number];
