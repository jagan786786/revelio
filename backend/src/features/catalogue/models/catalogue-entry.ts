/** What an admin typed → what is stored, and a refused save → its error. Pure. */
import {
  CatalogueShowroomNotFoundError,
  LocationRequiredError,
  ShowroomChangedError,
  ShowroomExistsError,
  UnknownPincodeError,
} from "../errors/catalogue.errors.js";
import type { ShowroomWriteResult } from "../repositories/catalogue.repository.js";
import {
  slugify,
  type AdminShowroom,
  type NewVariant,
  type ShowroomRecord,
} from "./catalogue.model.js";

export type NewShowroom = Omit<ShowroomRecord, "id"> & { id: string | null };
export type NewVariantInput = Omit<NewVariant, "id"> & { id: string | null };

export const newShowroom = (input: NewShowroom): ShowroomRecord => ({
  ...input,
  id: input.id ?? slugify(`${input.name} ${input.area}`),
});
export const newCar = (input: NewVariantInput): NewVariant => ({
  ...input,
  id: input.id ?? slugify(`${input.model} ${input.name}`),
});

export function unwrap(result: ShowroomWriteResult, showroom: ShowroomRecord): AdminShowroom {
  if (result.ok) return result.showroom;
  switch (result.reason) {
    case "exists":
      throw new ShowroomExistsError(showroom.id);
    case "not_found":
      throw new CatalogueShowroomNotFoundError(showroom.id);
    case "changed":
      throw new ShowroomChangedError();
    case "unknown_pincode":
      throw new UnknownPincodeError(showroom.pincode);
    case "location_required":
      throw new LocationRequiredError(showroom.pincode);
  }
}
