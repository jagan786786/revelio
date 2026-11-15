/**
 * Demo data for Hyderabad (Telangana). Every price, showroom and quote the app shows
 * comes from here, so swapping in live data only touches this file and `api.ts`.
 */
import type { CarVariant, ChargeBucketInfo, PriceLine, Showroom } from "./types";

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
    label: "Road tax",
    dealerAmount: 228_750,
    fairAmount: 228_750,
    bucket: "fixed",
    source: "Telangana transport rules · calculated",
    explanation: "The road tax is calculated from the vehicle price under Telangana rules.",
  },
  {
    id: "registration",
    label: "Registration, HSRP & smart card",
    dealerAmount: 11_500,
    fairAmount: 11_500,
    bucket: "fixed",
    source: "Telangana transport rules · calculated",
    explanation:
      "Government registration and number-plate charges. Ask for a receipt for each fee.",
  },
  {
    id: "tcs",
    label: "TCS (1%)",
    dealerAmount: 15_250,
    fairAmount: 15_250,
    bucket: "fixed",
    source: "Income Tax Department · 1% rule",
    explanation:
      "Tax collected at source on a vehicle sale above ₹10 lakh. It is creditable in your tax return.",
  },
  {
    id: "hypothecation",
    label: "Hypothecation",
    dealerAmount: 1_500,
    fairAmount: 1_500,
    bucket: "fixed",
    source: "Telangana transport rules · loan only",
    explanation: "A small registration entry fee, applicable when the vehicle is financed.",
  },
  {
    id: "insurance",
    label: "Insurance · zero-dep",
    dealerAmount: 55_200,
    fairAmount: 38_000,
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

export const showrooms: Showroom[] = [
  {
    id: "sri-venkateshwara",
    name: "Sri Venkateshwara Motors",
    area: "Kondapur",
    distanceKm: 2.4,
    effectivePrice: 18_20_000,
    confidence: "verified",
    verifiedDaysAgo: 4,
    highlights: [
      { label: "Insurance +12%", tone: "negative" },
      { label: "No handling charges", tone: "positive" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_29_000 },
      { label: "1 week ago", amount: 18_24_000 },
      { label: "4 days ago", amount: 18_20_000 },
    ],
  },
  {
    id: "deccan-auto",
    name: "Deccan Auto",
    area: "Gachibowli",
    distanceKm: 4.8,
    effectivePrice: 18_51_000,
    confidence: "verified",
    verifiedDaysAgo: 6,
    highlights: [
      { label: "Forced accessories", tone: "negative" },
      { label: "Insurance +35%", tone: "negative" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_61_000 },
      { label: "1 week ago", amount: 18_56_000 },
      { label: "6 days ago", amount: 18_51_000 },
    ],
  },
  {
    id: "metro-motors",
    name: "Metro Motors",
    area: "Miyapur",
    distanceKm: 7.1,
    effectivePrice: 18_34_000,
    confidence: "estimated",
    highlights: [
      { label: "No handling charges", tone: "positive" },
      { label: "Insurance +8%", tone: "negative" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_43_000 },
      { label: "1 week ago", amount: 18_39_000 },
      { label: "Estimated today", amount: 18_34_000 },
    ],
  },
  {
    id: "kukatpally-auto",
    name: "Kukatpally Auto Hub",
    area: "Kukatpally",
    distanceKm: 9.6,
    effectivePrice: 18_43_500,
    confidence: "verified",
    verifiedDaysAgo: 3,
    highlights: [
      { label: "Insurance +19%", tone: "negative" },
      { label: "No forced add-ons", tone: "positive" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_50_000 },
      { label: "1 week ago", amount: 18_47_000 },
      { label: "3 days ago", amount: 18_43_500 },
    ],
  },
  {
    id: "city-motors",
    name: "City Motors",
    area: "Madhapur",
    distanceKm: 10.8,
    effectivePrice: 18_39_000,
    confidence: "estimated",
    highlights: [
      { label: "Insurance +15%", tone: "negative" },
      { label: "Accessories optional", tone: "neutral" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_48_000 },
      { label: "1 week ago", amount: 18_43_000 },
      { label: "Estimated today", amount: 18_39_000 },
    ],
  },
  {
    id: "lakshmi-motors",
    name: "Lakshmi Motors",
    area: "Hafeezpet",
    distanceKm: 14.2,
    effectivePrice: 18_32_000,
    confidence: "verified",
    verifiedDaysAgo: 8,
    highlights: [
      { label: "Insurance +10%", tone: "negative" },
      { label: "No handling charges", tone: "positive" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_38_000 },
      { label: "1 week ago", amount: 18_35_000 },
      { label: "8 days ago", amount: 18_32_000 },
    ],
  },
];

export const chargeBuckets: ChargeBucketInfo[] = [
  {
    id: "fixed",
    title: "Fixed · must pay",
    shortLabel: "Fixed",
    description:
      "Ex-showroom price, Telangana road tax, registration, number plates, and applicable TCS follow published rules or the manufacturer price list.",
    source: "Manufacturer price lists · Telangana Transport Department · Income Tax Department",
  },
  {
    id: "range",
    title: "Fair range · shop around",
    shortLabel: "Market rate",
    description:
      "Insurance is a market price, not a fixed dealer charge. Compare the same cover and add-ons before choosing.",
    source: "Local Hyderabad market estimates · checked today",
  },
  {
    id: "optional",
    title: "Optional · you can refuse",
    shortLabel: "Optional",
    description:
      "Accessories and extended warranties are your choice. Separate handling and logistics fees are avoidable, not a statutory tax.",
    source: "Consumer Affairs guidance · optional dealer add-ons",
  },
];

export const sampleQuote = {
  fileName: "dealer-proforma-sample.pdf",
  variantId: defaultVariantId,
} as const;

/** Reference coordinates for the demo search (Kondapur, 500084). */
export const demoLocation = { label: "Kondapur, Hyderabad", lat: 17.46, lng: 78.36 } as const;
