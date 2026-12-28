/**
 * SERVICE: photos of cars. A photo is shown only with its author and the licence that lets us.
 */
import { isSpin, SPIN_COLUMNS, type CarPhoto } from "../../../shared/domain/car-photo.js";
import { jpegSize } from "../engine/jpeg.js";
import { CarNotFoundError, NoPhotoError, PhotoRefusedError } from "../errors/catalogue.errors.js";
import type { NewCarPhoto } from "../models/catalogue.model.js";
import type { CarPhotoRepository } from "../repositories/car-photo.repository.js";

type Limits = { bytes: number; least: number; side: number };
/** Narrower is blurred on a phone; larger only makes the page slow. */
const PHOTO: Limits = { bytes: 400 * 1024, least: 600, side: 2000 };
/** Many pictures in one, so larger as a whole. */
const SPIN: Limits = { bytes: 1536 * 1024, least: SPIN_COLUMNS * 480, side: 5000 };
/** Of one model, 360° views not counted. Enough for every part of a car, outside and inside. */
const MOST_PHOTOS = 40;

export class CarPhotoService {
  constructor(private readonly repository: CarPhotoRepository) {}

  list(variantId: string): Promise<CarPhoto[]> {
    return this.repository.list(variantId);
  }

  async image(photoId: string): Promise<Buffer> {
    const image = await this.repository.findImage(photoId);
    if (!image) throw new NoPhotoError();
    return image;
  }

  async add(variantId: string, photo: NewCarPhoto, by: string): Promise<CarPhoto> {
    const size = checkedSize(photo);
    const added = await this.repository.add(
      variantId,
      { ...photo, ...size },
      { most: MOST_PHOTOS, by },
    );
    if (added === null) throw new CarNotFoundError(variantId);
    if (added === "full") {
      throw new PhotoRefusedError(
        `This model has ${String(MOST_PHOTOS)} photos. Take one down first.`,
      );
    }
    return added;
  }

  async putFirst(photoId: string, by: string): Promise<void> {
    if (!(await this.repository.putFirst(photoId, by))) throw new NoPhotoError();
  }

  async remove(photoId: string, by: string): Promise<void> {
    if (!(await this.repository.remove(photoId, by))) throw new NoPhotoError();
  }
}

/** The size, once the picture is one we can serve. */
function checkedSize({ image, view, frames }: NewCarPhoto) {
  const limits = isSpin(view) ? SPIN : PHOTO;
  const size = jpegSize(image);
  if (!size) throw new PhotoRefusedError("This isn't a JPEG photo.");
  const { width, height } = size;
  if (image.length > limits.bytes) {
    throw new PhotoRefusedError(`Over ${String(limits.bytes / 1024)} KB.`);
  }
  if (width < limits.least) {
    throw new PhotoRefusedError(`Too small: at least ${String(limits.least)} pixels wide.`);
  }
  if (Math.max(width, height) > limits.side) {
    throw new PhotoRefusedError(`Too large: at most ${String(limits.side)} pixels a side.`);
  }
  // Every picture in a 360° view has the same size, in whole pixels, or it would tremble.
  if (frames !== null) {
    const rows = Math.ceil(frames / SPIN_COLUMNS);
    if (width % SPIN_COLUMNS !== 0 || height % rows !== 0) {
      throw new PhotoRefusedError("The pictures in this 360° view don't have the same size.");
    }
  }
  return size;
}
