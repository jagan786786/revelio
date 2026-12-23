/**
 * SERVICE: catalogue use cases for admins. Turns storage outcomes into domain errors.
 */
import { systemClock, todayInIndia, type Clock } from "../../../shared/utils/time.js";
import { CarNotFoundError, VariantExistsError } from "../errors/catalogue.errors.js";
import type {
  AdminCar,
  AdminShowroom,
  CarChanges,
  NewVariant,
  ShowroomRecord,
} from "../models/catalogue.model.js";
import {
  newCar,
  newShowroom,
  unwrap,
  type NewShowroom,
  type NewVariantInput,
} from "../models/catalogue-entry.js";
import type { CatalogueRepository } from "../repositories/catalogue.repository.js";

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
