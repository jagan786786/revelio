/**
 * SERVICE: catalogue use cases for admins. Turns storage outcomes into domain errors.
 */
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import {
  CarNotFoundError,
  CatalogueShowroomNotFoundError,
  LocationRequiredError,
  ShowroomChangedError,
  ShowroomExistsError,
  UnknownPincodeError,
  VariantExistsError,
} from "../errors/catalogue.errors.js";
import {
  slugify,
  type AdminCar,
  type AdminShowroom,
  type CarChanges,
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
  constructor(
    private readonly repository: CatalogueRepository,
    private readonly clock: Clock = systemClock,
  ) {}

  listShowrooms(): Promise<AdminShowroom[]> {
    return this.repository.listShowrooms();
  }

  /** The id defaults to the name and area as a slug ("metro-motors-miyapur"). */
  async createShowroom(input: NewShowroom, by: string): Promise<AdminShowroom> {
    const showroom = newShowroom(input);
    return unwrap(await this.repository.createShowroom(showroom, by), showroom);
  }

  async replaceShowroom(
    showroom: ShowroomRecord,
    version: number | null,
    by: string,
  ): Promise<AdminShowroom> {
    return unwrap(await this.repository.replaceShowroom(showroom, version, by), showroom);
  }

  /** The id defaults to model and name as a slug ("thar-lx-4wd-at"). */
  async createVariant(input: NewVariantInput, by: string): Promise<NewVariant> {
    const variant = newCar(input);
    if (!(await this.repository.createVariant(variant, by))) {
      throw new VariantExistsError(variant.id);
    }
    return variant;
  }

  listCars(): Promise<AdminCar[]> {
    return this.repository.listCars(todayInIndia(this.clock()));
  }

  async updateCar(car: CarChanges, by: string): Promise<CarChanges> {
    const outcome = await this.repository.updateCar(car, by);
    if (outcome === "not_found") throw new CarNotFoundError(car.id);
    if (outcome === "exists") throw new VariantExistsError(car.id);
    return car;
  }
}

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
