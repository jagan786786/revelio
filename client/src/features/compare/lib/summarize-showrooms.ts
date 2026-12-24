import { lowestPriced, type Showroom, type ShowroomComparison } from "@/services/fairquote";

/**
 * The numbers in the tiles above the board. The price range is over every showroom that matched,
 * also those beyond the end of the list; the other two are about the ones listed.
 */
export function summarizeShowrooms(data: ShowroomComparison | null) {
  const showrooms = data?.showrooms ?? [];
  const nearest = showrooms.reduce<Showroom | undefined>(
    (closest, showroom) =>
      !closest || showroom.distanceKm < closest.distanceKm ? showroom : closest,
    undefined,
  );
  return {
    range: data?.priceRange ?? null,
    /** Who asks for the lowest price: the list is sorted by price, so they are on it. */
    lowestName: lowestPriced(showrooms)?.name ?? null,
    verifiedCount: showrooms.filter((showroom) => showroom.confidence === "verified").length,
    nearest,
    /** Showrooms that matched but aren't listed. */
    notListed: (data?.total ?? 0) - showrooms.length,
  };
}
