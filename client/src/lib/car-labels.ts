import type { BODY_TYPES, FUELS, TRANSMISSIONS } from "@/services/fairquote";

/** The API's words for a car, as people say them. */
export const fuelLabel: Record<(typeof FUELS)[number], string> = {
  petrol: "Petrol",
  diesel: "Diesel",
  cng: "CNG",
  hybrid: "Hybrid",
  electric: "Electric",
};
export const gearboxLabel: Record<(typeof TRANSMISSIONS)[number], string> = {
  manual: "Manual",
  automatic: "Automatic",
};
export const bodyLabel: Record<(typeof BODY_TYPES)[number], string> = {
  hatchback: "Hatchback",
  sedan: "Sedan",
  suv: "SUV",
  muv: "MUV",
  pickup: "Pickup",
};
