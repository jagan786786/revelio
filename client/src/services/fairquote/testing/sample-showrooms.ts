import type { FairPriceInput } from "../pricing/pricing.types";
import type { PriceRange, Showroom, ShowroomComparison } from "../showrooms/showrooms.types";
import { calculateFairPrice, defaultFairPriceInput, findVariant } from "./sample-pricing";

/** For tests only: made-up showrooms, ranked for a purchase the way the API answers. */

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

function rank({ radiusKm, ...purchase }: FairPriceInput & { radiusKm: number }) {
  // Each sample showroom keeps its markup over the Thar's fair price and applies it to the
  // chosen car, scaled to the car's price, so no showroom ever lands below the fair price.
  const baseVariant = defaultFairPriceInput.variantId;
  const baseFair = calculateFairPrice({ variantId: baseVariant }).fairLow;
  const fair = calculateFairPrice(purchase).fairLow;
  const scale = findVariant(purchase.variantId).exShowroom / findVariant(baseVariant).exShowroom;
  return showrooms
    .filter((showroom) => showroom.distanceKm <= radiusKm)
    .map((showroom) => ({
      ...showroom,
      price: fair + Math.round(Math.max(showroom.price - baseFair, 0) * scale),
    }))
    .sort((left, right) => left.price - right.price)
    .map((showroom, index): Showroom => ({
      ...showroom,
      valuePrice: showroom.price,
      complete: true,
      badges: index === 0 ? ["lowest_price"] : [],
    }));
}

export function getSampleComparison({
  radiusKm = 20,
  ...purchase
}: Partial<FairPriceInput> & { radiusKm?: number } = {}): ShowroomComparison {
  const showrooms = rank({ ...defaultFairPriceInput, ...purchase, radiusKm });
  return {
    variant: findVariant(purchase.variantId ?? defaultFairPriceInput.variantId),
    radiusKm,
    total: showrooms.length,
    priceRange: priceRangeOf(showrooms),
    showrooms,
    sourceNote: "",
  };
}

export function priceRangeOf(showrooms: readonly Showroom[]): PriceRange | null {
  const prices = showrooms.filter((showroom) => showroom.complete).map(({ price }) => price);
  if (prices.length === 0) return null;
  return {
    completeQuotes: prices.length,
    lowest: Math.min(...prices),
    highest: Math.max(...prices),
  };
}
