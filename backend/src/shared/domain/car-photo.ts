/** Why we may show a photo. Licences that forbid business use, or changes, aren't here on purpose. */
export const PHOTO_LICENCES = [
  "cc0",
  "cc-by-2.0",
  "cc-by-3.0",
  "cc-by-4.0",
  "cc-by-sa-2.0",
  "cc-by-sa-3.0",
  "cc-by-sa-4.0",
  "permission",
  "own",
] as const;
export type PhotoLicence = (typeof PHOTO_LICENCES)[number];

/** A photo of a model, without the picture itself (GET /v1/car-photos/:photoId). */
export type CarPhoto = {
  id: string;
  width: number;
  height: number;
  /** Named beside the photo. */
  author: string;
  licence: PhotoLicence;
  sourceUrl: string | null;
};
