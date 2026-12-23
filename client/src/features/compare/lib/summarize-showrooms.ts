import { highestPriced, lowestPriced, type Showroom } from "@/services/fairquote";

/** The numbers in the tiles above the board. Only complete quotes have a comparable price. */
export function summarizeShowrooms(showrooms: readonly Showroom[]) {
  const verifiedCount = showrooms.filter((showroom) => showroom.confidence === "verified").length;
  const nearest = showrooms.reduce<Showroom | undefined>(
    (closest, showroom) =>
      !closest || showroom.distanceKm < closest.distanceKm ? showroom : closest,
    undefined,
  );
  return {
    lowest: lowestPriced(showrooms),
    highest: highestPriced(showrooms),
    verifiedCount,
    nearest,
  };
}
