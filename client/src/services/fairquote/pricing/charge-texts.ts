import type { ChargeBucketInfo, PriceLine } from "./pricing.types";

/** What each charge is, in the buyer's words. No amounts: those come from the API, always. */
export const chargeBuckets: ChargeBucketInfo[] = [
  {
    id: "fixed",
    title: "Must pay",
    shortLabel: "Fixed",
    description:
      "Ex-showroom price, road tax, registration, number plates, and applicable TCS follow published rules or the manufacturer price list.",
    source: "Manufacturer price lists · your state’s Transport Department · Income Tax Department",
  },
  {
    id: "range",
    title: "Shop around",
    shortLabel: "Market rate",
    description:
      "Insurance is a market price, not a fixed dealer charge. Compare the same cover and add-ons before choosing.",
    source: "Published market estimates for your state",
  },
  {
    id: "optional",
    title: "You can refuse",
    shortLabel: "Optional",
    description:
      "Accessories and extended warranties are your choice. Separate handling and logistics fees are avoidable, not a statutory tax.",
    source: "Consumer Affairs guidance · optional dealer add-ons",
  },
];

/** By the API's component. */
export const FIXED_CHARGE_TEXTS: Readonly<Record<string, string>> = {
  ex_showroom: "The manufacturer-set price before local taxes and insurance.",
  road_tax:
    "Lifetime road tax, a percentage of the ex-showroom price set by the state. The rate depends on the car's price slab.",
  road_safety_cess:
    "A one-time state cess collected with registration. It is the same at every showroom.",
  registration: "The RTO's fee to register a new car. Ask for the receipt.",
  hsrp: "The RTO's fee to register a new car. Ask for the receipt.",
  smart_card: "The RTO's fee to register a new car. Ask for the receipt.",
  tcs: "Tax collected at source on a vehicle sale above ₹10 lakh. It is creditable in your tax return.",
  hypothecation: "A small registration entry fee, applicable when the vehicle is financed.",
};

export const INSURANCE_TEXT = {
  label: "Insurance · zero-dep",
  explanation:
    "Insurance is your choice. Compare equivalent cover and add-ons with outside insurers.",
  whatToSay:
    "I’m comparing the same zero-depreciation cover outside. Please remove insurance from this quote.",
} as const;

/** What a dealer may add. Nobody has to pay it, so it is always fair at ₹0. */
export const OPTIONAL_CHARGES: readonly PriceLine[] = [
  {
    id: "accessories",
    label: "Dealer accessories package",
    source: "Optional dealer add-on · not required",
    explanation:
      "Accessories are optional. Ask for an itemised list and remove anything you did not choose.",
    whatToSay: "I only want the items I selected. Please remove the bundled accessories.",
  },
  {
    id: "handling",
    label: "Handling / logistics",
    source: "Consumer Affairs guidance · avoidable fee",
    explanation:
      "Separate handling or logistics charges are not a required government fee. Request removal.",
    whatToSay: "Please remove this handling charge; it is not a statutory registration fee.",
  },
  {
    id: "extended-warranty",
    label: "Extended warranty",
    source: "Optional dealer add-on · not required",
    explanation:
      "You can decide on an extended warranty separately; it is not required to buy the car.",
    whatToSay:
      "I’ll decide on an extended warranty after reviewing the terms. Please leave it off for now.",
  },
].map((line) => ({ ...line, bucket: "optional", dealerAmount: 0, fairAmount: 0 }) as const);
