import type { CarVariant } from "./catalogue.types";

export type ApiVariant = {
  id: string;
  brand: string;
  model: string;
  name: string;
  displayName: string;
  fuel?: CarVariant["fuel"];
};

export function toVariant(api: ApiVariant, exShowroom = 0): CarVariant {
  return {
    id: api.id,
    brand: api.brand,
    model: api.model,
    variant: api.name,
    name: api.displayName,
    exShowroom,
    ...(api.fuel && { fuel: api.fuel }),
  };
}
