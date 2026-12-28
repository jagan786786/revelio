/** What a buyer compares besides the price. Null = not known yet; nothing is ever guessed. */
export const BODY_TYPES = ["hatchback", "sedan", "suv", "muv", "pickup"] as const;

export type CarDetails = {
  bodyType: (typeof BODY_TYPES)[number] | null;
  seats: number | null;
  bootLitres: number | null;
  engineCc: number | null;
  powerBhp: number | null;
  /** As the maker claims: km per litre, or km per kg for CNG. */
  mileage: number | null;
  /** Electric cars: km on one charge, as the maker claims. */
  rangeKm: number | null;
  airbags: number | null;
  /** Where it was read: the maker's brochure, say. */
  source: string;
};
