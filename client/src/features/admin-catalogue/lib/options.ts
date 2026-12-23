import { FUELS, TRANSMISSIONS } from "@/services/fairquote";

export const fuelOptions = FUELS.map((fuel) => ({
  value: fuel,
  label: fuel === "cng" ? "CNG" : fuel[0]!.toUpperCase() + fuel.slice(1),
}));
export const transmissionOptions = TRANSMISSIONS.map((t) => ({
  value: t,
  label: t === "manual" ? "Manual" : "Automatic",
}));
export const labelOf = (options: { value: string; label: string }[], value: string) =>
  options.find((option) => option.value === value)?.label ?? value;
