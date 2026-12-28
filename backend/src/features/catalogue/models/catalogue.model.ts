/**
 * MODEL: what admins manage in the catalogue: showrooms and the cars we price.
 * Plain data, no I/O.
 */
import type { CarDetails } from "../../../shared/domain/car-details.js";
import type { CarPhoto, PhotoLicence, PhotoView } from "../../../shared/domain/car-photo.js";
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
export type AdminShowroom = ShowroomRecord & {
  latitude: number;
  longitude: number;
  /** Goes up with every save; send it back so an edit can't overwrite a newer one. */
  version: number;
  /** The showroom read out the code we sent to this email address. */
  emailConfirmed: boolean;
  /** The same for its WhatsApp number. */
  whatsappConfirmed: boolean;
};

/** What can change about a car. A different brand or model is a different car. */
export type CarChanges = {
  id: string;
  name: string;
  fuel: (typeof FUELS)[number];
  transmission: (typeof TRANSMISSIONS)[number];
  isActive: boolean;
  /** Left out: stays as it is. */
  details?: CarDetails | undefined;
};

export type AdminCar = Omit<CarChanges, "details"> & {
  details: CarDetails | null;
  /** The first photo of its model: every variant shares them. */
  photo: CarPhoto | null;
  brand: string;
  model: string;
  /** States with a price for it today; empty = buyers can't price it. */
  pricedIn: string[];
};

export type NewVariant = {
  id: string;
  brand: string;
  model: string;
  name: string;
  fuel: (typeof FUELS)[number];
  transmission: (typeof TRANSMISSIONS)[number];
  details?: CarDetails | undefined;
};

/** A photo as staff upload it, with why we may show it. */
export type NewCarPhoto = {
  image: Buffer;
  view: PhotoView;
  part: string | null;
  frames: number | null;
  author: string;
  licence: PhotoLicence;
  sourceUrl: string | null;
  /** Who allowed it, and when. For us, never shown to buyers. */
  permission: string | null;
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
