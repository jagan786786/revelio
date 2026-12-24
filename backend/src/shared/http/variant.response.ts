import type { Variant } from "../domain/pricing.js";

export function toVariantJson(variant: Variant) {
  return {
    id: variant.id,
    brand: variant.brand,
    model: variant.model,
    name: variant.name,
    displayName: `${variant.brand} ${variant.model} ${variant.name}`,
    fuel: variant.fuel,
    transmission: variant.transmission,
  };
}
