/**
 * MODEL: what admins manage in the catalogue: showrooms and the cars we price.
 * Plain data, no I/O.
 */
export const FUELS = ["petrol", "diesel", "cng", "electric", "hybrid"] as const;
export const TRANSMISSIONS = ["manual", "automatic"] as const;

/** Every editable field of a showroom. Coordinates default to the pincode's centre. */
export type ShowroomRecord = {
  id: string;
  brand: string;
  name: string;
  address: string;
  area: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  openingHours: string | null;
  isActive: boolean;
};

/** A showroom as stored: coordinates always known. */
export type AdminShowroom = ShowroomRecord & { latitude: number; longitude: number };

export type NewVariant = {
  id: string;
  brand: string;
  model: string;
  name: string;
  fuel: (typeof FUELS)[number];
  transmission: (typeof TRANSMISSIONS)[number];
};

/** URL-safe id from free text: "Metro Motors, Miyapur" → "metro-motors-miyapur". */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
