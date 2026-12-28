/**
 * REPOSITORY (interface): photos of cars, by model. What is taken down stays stored, and is served to
 * nobody.
 */
import type { CarPhoto } from "../../../shared/domain/car-photo.js";
import type { NewCarPhoto } from "../models/catalogue.model.js";

export type SizedCarPhoto = NewCarPhoto & { width: number; height: number };

export interface CarPhotoRepository {
  /** Those shown for the model of this car: outside, inside, then the 360° views; each in its order. */
  list(variantId: string): Promise<CarPhoto[]>;
  /** The picture, while it is shown; null after it was taken down. */
  findImage(photoId: string): Promise<Buffer | null>;
  /**
   * For the model of this car, after those it has; a 360° view in place of the one before.
   * "full": it has `most` already. Null: no such car.
   */
  add(
    variantId: string,
    photo: SizedCarPhoto,
    options: { most: number; by: string },
  ): Promise<CarPhoto | "full" | null>;
  /** Before all others of its view. False: there is no such photo. */
  putFirst(photoId: string, by: string): Promise<boolean>;
  /** False: there is none to take down. */
  remove(photoId: string, by: string): Promise<boolean>;
}
