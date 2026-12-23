/**
 * How a car is bought. Shared by every feature that prices a purchase (fair price, quote
 * audit), so they agree on the allowed values.
 */
export const OWNER_TYPES = [
  "individual", // a person's first car
  "individual_additional", // a person's second or later car: taxed more in some states
  "company",
] as const;
export type OwnerType = (typeof OWNER_TYPES)[number];

export const PAYMENT_MODES = ["cash", "loan"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];
