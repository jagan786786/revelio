/**
 * SERVICE: photos of cars. A photo is shown only with its author and the licence that lets us.
 */
import type { CarPhoto } from "../../../shared/domain/car-photo.js";
import { jpegSize } from "../engine/jpeg.js";
import { CarNotFoundError, NoPhotoError, PhotoRefusedError } from "../errors/catalogue.errors.js";
import type { NewCarPhoto } from "../models/catalogue.model.js";
import type { CarPhotoRepository } from "../repositories/car-photo.repository.js";

export const MOST_PHOTO_BYTES = 400 * 1024;
/** Smaller than this it is blurred on a phone; larger only makes the page slow. */
const LEAST_WIDTH = 600;
const MOST_SIDE = 2000;

export class CarPhotoService {
  constructor(private readonly repository: CarPhotoRepository) {}

  async image(photoId: string): Promise<Buffer> {
    const image = await this.repository.findImage(photoId);
    if (!image) throw new NoPhotoError();
    return image;
  }

  async replace(variantId: string, photo: NewCarPhoto, by: string): Promise<CarPhoto> {
    const size = jpegSize(photo.image);
    if (!size) throw new PhotoRefusedError("This isn't a JPEG photo.");
    if (photo.image.length > MOST_PHOTO_BYTES) throw new PhotoRefusedError("Over 400 KB.");
    if (size.width < LEAST_WIDTH) {
      throw new PhotoRefusedError(`Too small: at least ${String(LEAST_WIDTH)} pixels wide.`);
    }
    if (Math.max(size.width, size.height) > MOST_SIDE) {
      throw new PhotoRefusedError(`Too large: at most ${String(MOST_SIDE)} pixels a side.`);
    }
    const saved = await this.repository.replace(variantId, { ...photo, ...size }, by);
    if (!saved) throw new CarNotFoundError(variantId);
    return saved;
  }

  async remove(variantId: string, by: string): Promise<void> {
    if (!(await this.repository.remove(variantId, by))) throw new NoPhotoError();
  }
}
