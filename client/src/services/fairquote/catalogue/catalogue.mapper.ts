import type { CarVariant } from "./catalogue.types";

export type ApiVariant = {
  id: string;
  brand: string;
  model: string;
  name: string;
  displayName: string;
};

export function toVariant(api: ApiVariant, exShowroom = 0): CarVariant {
  return {
    id: api.id,
    brand: api.brand,
    model: api.model,
    variant: api.name,
    name: api.displayName,
    exShowroom,
  };
}
