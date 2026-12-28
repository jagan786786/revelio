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

/** What a photo can show, outside and inside: together, all of the car. */
export const PHOTO_PARTS = {
  exterior: ["front", "corner", "side", "rear", "lights", "wheel", "boot", "engine", "other"],
  interior: [
    ...["dashboard", "steering", "screen", "controls", "front-seats", "rear-seats"],
    ...["roof", "storage", "other"],
  ],
} as const;
export const PHOTO_VIEWS = ["exterior", "interior", "spin-exterior", "spin-interior"] as const;
export type PhotoView = (typeof PHOTO_VIEWS)[number];
export const isSpin = (view: PhotoView) => view.startsWith("spin-");
/** A 360° view is one picture with many in it, this many in a row. */
export const SPIN_COLUMNS = 4;

/** A photo of a model, without the picture itself (GET /v1/car-photos/:photoId). */
export type CarPhoto = {
  id: string;
  view: PhotoView;
  /** Null for a 360° view: it shows everything. */
  part: string | null;
  /** How many pictures a 360° view has in it; null for a photo. */
  frames: number | null;
  width: number;
  height: number;
  /** Named beside the photo. */
  author: string;
  licence: PhotoLicence;
  sourceUrl: string | null;
};
