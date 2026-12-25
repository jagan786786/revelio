export const FUEL_KINDS = ["petrol", "diesel", "cng", "electric"] as const;
export type FuelKind = (typeof FUEL_KINDS)[number];

/** Round figures to start from. The buyer puts in their own car's and today's price. */
export const FUELS: Record<
  FuelKind,
  { label: string; unit: string; start: { kmPerUnit: number; pricePerUnit: number } }
> = {
  petrol: { label: "Petrol", unit: "litre", start: { kmPerUnit: 15, pricePerUnit: 100 } },
  diesel: { label: "Diesel", unit: "litre", start: { kmPerUnit: 18, pricePerUnit: 100 } },
  cng: { label: "CNG", unit: "kg", start: { kmPerUnit: 22, pricePerUnit: 100 } },
  electric: { label: "Electric", unit: "kWh", start: { kmPerUnit: 7, pricePerUnit: 10 } },
};

/** What to fill it with: a hybrid takes petrol, and so does a car that doesn't say. */
export const fuelOf = (fuel: string | undefined): FuelKind =>
  FUEL_KINDS.find((kind) => kind === fuel) ?? "petrol";
