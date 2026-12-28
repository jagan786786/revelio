import { PHOTO_PARTS, type CarPhoto, type PhotoPart } from "@/services/fairquote";

type Side = keyof typeof PHOTO_PARTS;

/** Parts of the car that no photo shows yet. */
export const missingParts = (view: Side, photos: readonly Pick<CarPhoto, "view" | "part">[]) => {
  const shown = new Set(photos.filter((one) => one.view === view).map(({ part }) => part));
  return PHOTO_PARTS[view].filter((part) => part !== "other" && !shown.has(part));
};

/** What new photos probably show: the missing parts in order, for a person to correct. */
export function guessParts(
  view: Side,
  photos: readonly Pick<CarPhoto, "view" | "part">[],
  count: number,
): PhotoPart[] {
  const missing = missingParts(view, photos);
  return Array.from({ length: count }, (_, at) => missing[at] ?? "other");
}
