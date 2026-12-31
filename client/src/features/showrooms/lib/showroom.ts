import { routes } from "@/config/navigation";
import { openState } from "@/lib/opening-hours";
import type { CarOnSale, NearbyShowroom, ShowroomProfile } from "@/services/fairquote";

export const showroomHref = (id: string) => `${routes.showrooms}/${encodeURIComponent(id)}`;

/**
 * The address with its area and pincode, neither of them twice, and without the showroom's own name in
 * front: that is written above it.
 */
export function fullAddress({
  name,
  address,
  area,
  pincode,
}: Pick<ShowroomProfile, "name" | "address" | "area" | "pincode">): string {
  const street = address.startsWith(`${name}, `) ? address.slice(name.length + 2) : address;
  return [street, !street.includes(area) && area, !street.includes(pincode) && pincode]
    .filter(Boolean)
    .join(", ");
}

/** Whether it is open at a moment. Null when its hours don't say that for sure. */
export const openAt = (
  { openingHours }: Pick<ShowroomProfile, "openingHours">,
  now: Date,
): boolean | null => openState(openingHours, now)?.open ?? null;

/** The models a showroom has a price for, each once, by name. */
export const modelsAt = ({ variantIds }: NearbyShowroom, cars: readonly CarOnSale[]): string[] => [
  ...new Set(
    cars
      .filter(({ variant }) => variantIds.includes(variant.id))
      .map(({ variant }) => variant.model),
  ),
];
