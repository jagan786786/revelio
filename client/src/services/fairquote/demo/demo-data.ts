/**
 * Demo data for Hyderabad (Telangana). Every price, showroom and quote the app shows
 * comes from here, so swapping in live data only touches this file and `fairquote.service.ts`.
 */
import type {
  CarVariant,
  ChargeBucketInfo,
  PriceLine,
  Showroom,
} from "@/services/fairquote/models";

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
    source: "Central Motor Vehicles Rules · indicative",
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
    source: "RC smart card fee · indicative",
    explanation: "The registration certificate printed as a card.",
  },
  {
    id: "tcs",
    label: "TCS (1%)",
    dealerAmount: 15_250,
    fairAmount: 15_250,
    bucket: "fixed",
    source: "Income-tax Act s. 206C(1F) · 1%",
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

// Sample showroom totals, moved up by ₹41,150 from the app's copy so they sit above the fair
// price under the slab road tax and cess the website applies (see telangana-rules.ts).
/** The rest (badges, value) is worked out for the chosen car: see the service. */
export type DemoShowroom = Omit<Showroom, "valuePrice" | "complete" | "badges">;

export const showrooms: DemoShowroom[] = [
  {
    id: "sri-venkateshwara",
    name: "Sri Venkateshwara Motors",
    area: "Kondapur",
    distanceKm: 2.4,
    price: 18_61_150,
    confidence: "verified",
    verifiedDaysAgo: 4,
    highlights: [
      { label: "Insurance +12%", tone: "negative" },
      { label: "No handling charges", tone: "positive" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_70_150 },
      { label: "1 week ago", amount: 18_65_150 },
      { label: "4 days ago", amount: 18_61_150 },
    ],
  },
  {
    id: "deccan-auto",
    name: "Deccan Auto",
    area: "Gachibowli",
    distanceKm: 4.8,
    price: 18_92_150,
    confidence: "verified",
    verifiedDaysAgo: 6,
    highlights: [
      { label: "Forced accessories", tone: "negative" },
      { label: "Insurance +35%", tone: "negative" },
    ],
    history: [
      { label: "2 weeks ago", amount: 19_02_150 },
      { label: "1 week ago", amount: 18_97_150 },
      { label: "6 days ago", amount: 18_92_150 },
    ],
  },
  {
    id: "metro-motors",
    name: "Metro Motors",
    area: "Miyapur",
    distanceKm: 7.1,
    price: 18_75_150,
    confidence: "estimated",
    highlights: [
      { label: "No handling charges", tone: "positive" },
      { label: "Insurance +8%", tone: "negative" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_84_150 },
      { label: "1 week ago", amount: 18_80_150 },
      { label: "Estimated today", amount: 18_75_150 },
    ],
  },
  {
    id: "kukatpally-auto",
    name: "Kukatpally Auto Hub",
    area: "Kukatpally",
    distanceKm: 9.6,
    price: 18_84_650,
    confidence: "verified",
    verifiedDaysAgo: 3,
    highlights: [
      { label: "Insurance +19%", tone: "negative" },
      { label: "No forced add-ons", tone: "positive" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_91_150 },
      { label: "1 week ago", amount: 18_88_150 },
      { label: "3 days ago", amount: 18_84_650 },
    ],
  },
  {
    id: "city-motors",
    name: "City Motors",
    area: "Madhapur",
    distanceKm: 10.8,
    price: 18_80_150,
    confidence: "estimated",
    highlights: [
      { label: "Insurance +15%", tone: "negative" },
      { label: "Accessories optional", tone: "neutral" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_89_150 },
      { label: "1 week ago", amount: 18_84_150 },
      { label: "Estimated today", amount: 18_80_150 },
    ],
  },
  {
    id: "lakshmi-motors",
    name: "Lakshmi Motors",
    area: "Hafeezpet",
    distanceKm: 14.2,
    price: 18_73_150,
    confidence: "verified",
    verifiedDaysAgo: 8,
    highlights: [
      { label: "Insurance +10%", tone: "negative" },
      { label: "No handling charges", tone: "positive" },
    ],
    history: [
      { label: "2 weeks ago", amount: 18_79_150 },
      { label: "1 week ago", amount: 18_76_150 },
      { label: "8 days ago", amount: 18_73_150 },
    ],
  },
];

export const chargeBuckets: ChargeBucketInfo[] = [
  {
    id: "fixed",
    title: "Must pay",
    shortLabel: "Fixed",
    description:
      "Ex-showroom price, Telangana road tax, registration, number plates, and applicable TCS follow published rules or the manufacturer price list.",
    source: "Manufacturer price lists · Telangana Transport Department · Income Tax Department",
  },
  {
    id: "range",
    title: "Shop around",
    shortLabel: "Market rate",
    description:
      "Insurance is a market price, not a fixed dealer charge. Compare the same cover and add-ons before choosing.",
    source: "Local Hyderabad market estimates · checked today",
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

/** Reference coordinates for the demo search (Kondapur, 500084). */
export const demoLocation = { label: "Kondapur, Hyderabad", lat: 17.46, lng: 78.36 } as const;
