export type CarVariant = {
  id: string;
  brand: string;
  model: string;
  variant: string;
  name: string;
  exShowroom: number;
};

export type ChargeBucket = "fixed" | "range" | "optional";

export type PriceLine = {
  id: string;
  label: string;
  dealerAmount: number;
  fairAmount: number;
  bucket: ChargeBucket;
  source: string;
  explanation: string;
  whatToSay?: string;
};

export type FairPriceResponse = {
  variant: CarVariant;
  pincode: string;
  ownerType: "individual" | "company";
  loan: boolean;
  fixedTotal: number;
  fairLow: number;
  fairHigh: number;
  insuranceLow: number;
  insuranceHigh: number;
  lines: PriceLine[];
  sourceDate: string;
};

export type QuoteUploadResponse = {
  status: "review";
  fileName: string;
  lines: PriceLine[];
  dealerTotal: number;
  fair: FairPriceResponse;
  savings: number;
};

export type Showroom = {
  id: string;
  name: string;
  area: string;
  distanceKm: number;
  effectivePrice: number;
  confidence: "verified" | "estimated";
  verifiedDaysAgo?: number;
  chips: string[];
  history: { label: string; amount: number }[];
};

export type ShowroomComparisonResponse = {
  variant: CarVariant;
  radiusKm: number;
  showrooms: Showroom[];
  sourceDate: string;
};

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

export const defaultVariantId = cars[0].id;
export const samplePincode = "500084";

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
    chips: ["Insurance +12%", "No handling charges"],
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
    chips: ["Forced accessories", "Insurance +35%"],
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
    chips: ["No handling charges", "Insurance +8%"],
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
    chips: ["Insurance +19%", "No forced add-ons"],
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
    chips: ["Insurance +15%", "Accessories optional"],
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
    chips: ["Insurance +10%", "No handling charges"],
    history: [
      { label: "2 weeks ago", amount: 18_38_000 },
      { label: "1 week ago", amount: 18_35_000 },
      { label: "8 days ago", amount: 18_32_000 },
    ],
  },
];

export const explanationBuckets = [
  {
    id: "fixed",
    title: "Fixed · must pay",
    description:
      "Ex-showroom price, Telangana road tax, registration, number plates, and applicable TCS follow published rules or the manufacturer price list.",
    source: "Manufacturer price lists · Telangana Transport Department · Income Tax Department",
  },
  {
    id: "range",
    title: "Fair range · shop around",
    description:
      "Insurance is a market price, not a fixed dealer charge. Compare the same cover and add-ons before choosing.",
    source: "Local Hyderabad market estimates · checked today",
  },
  {
    id: "optional",
    title: "Optional · you can refuse",
    description:
      "Accessories and extended warranties are your choice. Separate handling and logistics fees are avoidable, not a statutory tax.",
    source: "Consumer Affairs guidance · optional dealer add-ons",
  },
];
