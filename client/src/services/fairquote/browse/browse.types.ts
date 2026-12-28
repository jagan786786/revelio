import type { CarVariant, TRANSMISSIONS } from "../catalogue/catalogue.types";
import type { ShowroomConfidence } from "../showrooms/showrooms.types";

export const BODY_TYPES = ["hatchback", "sedan", "suv", "muv", "pickup"] as const;

/** What a buyer compares besides the price. Null = not known yet; the app says so. */
export type CarDetails = {
  bodyType: (typeof BODY_TYPES)[number] | null;
  seats: number | null;
  bootLitres: number | null;
  engineCc: number | null;
  powerBhp: number | null;
  /** As the maker claims: km per litre, or per kg for CNG. */
  mileage: number | null;
  /** Electric cars: km on one charge, as the maker claims. */
  rangeKm: number | null;
  airbags: number | null;
  /** Where it was read. */
  source: string;
};

/** A car with its price at one place, in rupees. */
export type CarOnSale = {
  variant: CarVariant & { transmission?: (typeof TRANSMISSIONS)[number] };
  exShowroom: number;
  /** A fair on-road price: from the cheapest usual insurance to the dearest. */
  fairLow: number;
  fairHigh: number;
  details: CarDetails | null;
};
/** Cheapest first. */
export type CarsOnSale = { asOf: string; locality: string; cars: CarOnSale[] };

/** A showroom as anybody may see it. */
export type ShowroomProfile = {
  id: string;
  name: string;
  brand: string;
  address: string;
  area: string;
  pincode: string;
  location: { latitude: number; longitude: number };
  openingHours: string | null;
  contact: { phone: string; whatsapp: string | null; email: string | null; website: string | null };
};
export type NearbyShowroom = {
  showroom: ShowroomProfile;
  distanceKm: number;
  /** The cars we have a quote for from there. */
  variantIds: string[];
};

/** What one car costs at one showroom, next to its fair price there. */
export type ShowroomPrice = {
  offerId: number;
  variantId: string;
  price: number;
  fairLow: number;
  fairHigh: number;
  /** False when the quote leaves charges out: then it can't be called fair. */
  complete: boolean;
  missingCharges: string[];
  confidence: ShowroomConfidence;
  /** Days since we collected the quote; only for one we have seen in writing. */
  verifiedDaysAgo?: number;
  /** Null when the showroom didn't say. */
  waitingDays: number | null;
  validUntil: string | null;
  collectedOn: string;
  /** What comes with it; one that not everybody gets says for whom. */
  extras: string[];
};
export type ShowroomPrices = {
  asOf: string;
  showroom: ShowroomProfile;
  /** Null when we can't place the buyer's pincode on the map. */
  distanceKm: number | null;
  prices: ShowroomPrice[];
};
