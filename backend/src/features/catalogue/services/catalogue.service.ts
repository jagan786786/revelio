/**
 * SERVICE: catalogue use cases for admins. Turns storage outcomes into domain errors.
 */
import {
  CatalogueShowroomNotFoundError,
  LocationRequiredError,
  ShowroomExistsError,
  UnknownPincodeError,
  VariantExistsError,
} from "../errors/catalogue.errors.js";
import {
  slugify,
  type AdminShowroom,
  type NewVariant,
  type ShowroomRecord,
} from "../models/catalogue.model.js";
import type {
  CatalogueRepository,
  ShowroomWriteResult,
} from "../repositories/catalogue.repository.js";

export type NewShowroom = Omit<ShowroomRecord, "id"> & { id: string | null };
export type NewVariantInput = Omit<NewVariant, "id"> & { id: string | null };

export class CatalogueService {
  constructor(private readonly repository: CatalogueRepository) {}

  listShowrooms(): Promise<AdminShowroom[]> {
    return this.repository.listShowrooms();
  }

  /** The id defaults to the name and area as a slug ("metro-motors-miyapur"). */
  async createShowroom(input: NewShowroom): Promise<AdminShowroom> {
    const showroom = { ...input, id: input.id ?? slugify(`${input.name} ${input.area}`) };
    return unwrap(await this.repository.createShowroom(showroom), showroom);
  }

  async replaceShowroom(showroom: ShowroomRecord): Promise<AdminShowroom> {
    return unwrap(await this.repository.replaceShowroom(showroom), showroom);
  }

  /** The id defaults to model and name as a slug ("thar-lx-4wd-at"). */
  async createVariant(input: NewVariantInput): Promise<NewVariant> {
    const variant = { ...input, id: input.id ?? slugify(`${input.model} ${input.name}`) };
    if (!(await this.repository.createVariant(variant))) throw new VariantExistsError(variant.id);
    return variant;
  }
}

function unwrap(result: ShowroomWriteResult, showroom: ShowroomRecord): AdminShowroom {
  if (result.ok) return result.showroom;
  switch (result.reason) {
    case "exists":
      throw new ShowroomExistsError(showroom.id);
    case "not_found":
      throw new CatalogueShowroomNotFoundError(showroom.id);
    case "unknown_pincode":
      throw new UnknownPincodeError(showroom.pincode);
    case "location_required":
      throw new LocationRequiredError(showroom.pincode);
  }
}
