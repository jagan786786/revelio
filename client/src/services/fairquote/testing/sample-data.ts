import type { CarVariant } from "../catalogue/catalogue.types";
import type { PriceLine } from "../pricing/pricing.types";

/** For tests only: made-up cars and a made-up quote. */

export const cars: CarVariant[] = [
  {
    id: "thar-lx-4wd-at",
    brand: "Mahindra",
    model: "Thar",
    variant: "LX 4WD AT",
    name: "Mahindra Thar LX 4WD AT",
    exShowroom: 1_525_000,
  },
  {
    id: "creta-sx-o",
    brand: "Hyundai",
    model: "Creta",
    variant: "SX(O)",
    name: "Hyundai Creta SX(O)",
    exShowroom: 1_618_000,
  },
  {
    id: "nexon-creative-plus",
    brand: "Tata",
    model: "Nexon",
    variant: "Creative+",
    name: "Tata Nexon Creative+",
    exShowroom: 1_120_000,
  },
];

export const defaultVariantId = "thar-lx-4wd-at";
export const samplePincode = "500084";

/** Line items from a sample Thar proforma — also the template every fair-price calculation fills in. */
export const sampleQuoteLines: PriceLine[] = [
  {
    id: "ex-showroom",
    label: "Ex-showroom price",
    dealerAmount: 1_525_000,
    fairAmount: 1_525_000,
    bucket: "fixed",
    source: "Mahindra price list · Telangana",
    explanation: "The manufacturer-set price before local taxes and insurance.",
  },
  {
    id: "road-tax",
    label: "Road tax (18%)",
    dealerAmount: 274_500,
    fairAmount: 274_500,
    bucket: "fixed",
    source: "Telangana road tax slab · ₹10–20 lakh",
    explanation:
      "Lifetime road tax, a percentage of the ex-showroom price set by the state. The rate depends on the car's price slab.",
  },
  {
    id: "road-safety-cess",
    label: "Road safety cess",
    dealerAmount: 5_000,
    fairAmount: 5_000,
    bucket: "fixed",
    source: "TG MV Taxation (Amendment) Act 2026",
    explanation: "A one-time state cess on new cars at first registration. The same everywhere.",
  },
  {
    id: "registration",
    label: "Registration fee",
    dealerAmount: 600,
    fairAmount: 600,
    bucket: "fixed",
    source: "Central Motor Vehicles Rules, rule 81",
    explanation: "The RTO's fee to register a new car. Ask for the receipt.",
  },
  {
    id: "hsrp",
    label: "Number plates (HSRP)",
    dealerAmount: 1_100,
    fairAmount: 1_100,
    bucket: "fixed",
    source: "High-security number plate · indicative",
    explanation: "The tamper-proof number plates every new car must have.",
  },
  {
    id: "smart-card",
    label: "RC smart card",
    dealerAmount: 200,
    fairAmount: 200,
    bucket: "fixed",
    source: "Central Motor Vehicles Rules, rule 81",
    explanation: "The registration certificate printed as a card.",
  },
  {
    id: "tcs",
    label: "TCS (1%)",
    dealerAmount: 15_250,
    fairAmount: 15_250,
    bucket: "fixed",
    source: "Income-tax Act, 2025, s. 394(1) · 1%",
    explanation:
      "Tax collected at source on a vehicle sale above ₹10 lakh. It is creditable in your tax return.",
  },
  {
    id: "hypothecation",
    label: "Hypothecation",
    dealerAmount: 1_500,
    fairAmount: 1_500,
    bucket: "fixed",
    source: "Hypothecation on the RC · loan only",
    explanation: "A small registration entry fee, applicable when the vehicle is financed.",
  },
  {
    id: "insurance",
    label: "Insurance · zero-dep",
    dealerAmount: 101_000,
    fairAmount: 53_375,
    bucket: "range",
    source: "Hyderabad market estimate · checked today",
    explanation:
      "Insurance is your choice. Compare equivalent cover and add-ons with outside insurers.",
    whatToSay:
      "I’m comparing the same zero-depreciation cover outside. Please remove insurance from this quote.",
  },
  {
    id: "accessories",
    label: "Dealer accessories package",
    dealerAmount: 13_200,
    fairAmount: 0,
    bucket: "optional",
    source: "Optional dealer add-on · not required",
    explanation:
      "Accessories are optional. Ask for an itemised list and remove anything you did not choose.",
    whatToSay: "I only want the items I selected. Please remove the bundled accessories.",
  },
  {
    id: "handling",
    label: "Handling / logistics",
    dealerAmount: 8_000,
    fairAmount: 0,
    bucket: "optional",
    source: "Consumer Affairs guidance · avoidable fee",
    explanation:
      "Separate handling or logistics charges are not a required government fee. Request removal.",
    whatToSay: "Please remove this handling charge; it is not a statutory registration fee.",
  },
  {
    id: "extended-warranty",
    label: "Extended warranty",
    dealerAmount: 0,
    fairAmount: 0,
    bucket: "optional",
    source: "Optional dealer add-on · not required",
    explanation:
      "You can decide on an extended warranty separately; it is not required to buy the car.",
    whatToSay:
      "I’ll decide on an extended warranty after reviewing the terms. Please leave it off for now.",
  },
];
