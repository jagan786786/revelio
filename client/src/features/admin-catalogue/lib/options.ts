import { NOT_KNOWN } from "./car-details";
import { bodyLabel, fuelLabel, gearboxLabel } from "@/lib/car-labels";
import { BODY_TYPES, FUELS, TRANSMISSIONS } from "@/services/fairquote";

export const fuelOptions = FUELS.map((fuel) => ({ value: fuel, label: fuelLabel[fuel] }));
export const bodyOptions = [
  { value: NOT_KNOWN, label: "Not known" },
  ...BODY_TYPES.map((body) => ({ value: body as string, label: bodyLabel[body] })),
];
export const transmissionOptions = TRANSMISSIONS.map((one) => ({
  value: one,
  label: gearboxLabel[one],
}));
export const labelOf = (options: { value: string; label: string }[], value: string) =>
  options.find((option) => option.value === value)?.label ?? value;
