import type { CarDetails, CarOnSale } from "@/services/fairquote";

export const noDetails: CarDetails = {
  bodyType: null,
  seats: null,
  bootLitres: null,
  engineCc: null,
  powerBhp: null,
  mileage: null,
  rangeKm: null,
  airbags: null,
  source: "Maker's brochure",
};

type Given = Pick<CarOnSale["variant"], "id" | "brand" | "model" | "variant" | "fuel"> & {
  /** The middle of its fair range. */
  price: number;
  details?: Partial<CarDetails>;
};
export const aCar = ({ price, details, ...variant }: Given): CarOnSale => ({
  variant: {
    fuel: "petrol",
    transmission: "manual",
    ...variant,
    name: `${variant.brand} ${variant.model} ${variant.variant}`,
    exShowroom: price - 200_000,
  },
  exShowroom: price - 200_000,
  fairLow: price - 10_000,
  fairHigh: price + 10_000,
  details: details ? { ...noDetails, ...details } : null,
  photo: null,
});
