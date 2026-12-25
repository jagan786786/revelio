export type CarVariant = {
  id: string;
  brand: string;
  model: string;
  variant: string;
  name: string;
  exShowroom: number;
  /** From the API; the demo's cars don't say. */
  fuel?: (typeof FUELS)[number];
};

/** A showroom as admins manage it. */
export type AdminShowroom = {
  id: string;
  brand: string;
  name: string;
  address: string;
  area: string;
  pincode: string;
  latitude: number;
  longitude: number;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  openingHours: string | null;
  isActive: boolean;
  /** Goes up with every save; sent back so an edit can't overwrite a newer one. */
  version: number;
  /** The showroom has read out the code we sent to `email`. */
  emailConfirmed: boolean;
  /** The same for `whatsapp`. */
  whatsappConfirmed: boolean;
};

/**
 * What an admin fills in. The id comes from the name and area when left empty; the map
 * position from the pincode's centre when left null (needed only if the pincode has none).
 */
export type ShowroomInput = Omit<
  AdminShowroom,
  "id" | "latitude" | "longitude" | "version" | "emailConfirmed" | "whatsappConfirmed"
> & {
  id: string | null;
  latitude: number | null;
  longitude: number | null;
};

export const FUELS = ["petrol", "diesel", "cng", "electric", "hybrid"] as const;
export const TRANSMISSIONS = ["manual", "automatic"] as const;

/** A car to add to the catalogue; the id comes from model and name when left empty. */
export type NewCar = {
  id: string | null;
  brand: string;
  model: string;
  name: string;
  fuel: (typeof FUELS)[number];
  transmission: (typeof TRANSMISSIONS)[number];
};

/** How a showroom gets enquiries, once it has confirmed the address or number. */
export type CheckedChannel = "email" | "whatsapp";
