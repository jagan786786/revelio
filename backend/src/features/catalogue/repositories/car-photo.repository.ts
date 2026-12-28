/**
 * REPOSITORY (interface): photos of cars. One is shown for a model at a time; those it replaced stay
 * stored and are served to nobody.
 */
import type { CarPhoto } from "../../../shared/domain/car-photo.js";
import type { NewCarPhoto } from "../models/catalogue.model.js";

export interface CarPhotoRepository {
  /** The picture, while it is shown; null after it was replaced or taken down. */
  findImage(photoId: string): Promise<Buffer | null>;
  /** For the model of this car, in place of the one shown now. Null: no such car. */
  replace(
    variantId: string,
    photo: NewCarPhoto & { width: number; height: number },
    by: string,
  ): Promise<CarPhoto | null>;
  /** False: there is none to take down. */
  remove(variantId: string, by: string): Promise<boolean>;
}
