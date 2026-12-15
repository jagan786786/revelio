import type { Showroom } from "@/services/fairquote";

/** The four numbers in the tiles above the board. Showrooms arrive cheapest first. */
export function summarizeShowrooms(showrooms: readonly Showroom[]) {
  const bestPrice = showrooms[0]?.effectivePrice ?? 0;
  const worstPrice = showrooms.at(-1)?.effectivePrice ?? bestPrice;
  const verifiedCount = showrooms.filter((showroom) => showroom.confidence === "verified").length;
  const nearest = showrooms.reduce<Showroom | undefined>(
    (closest, showroom) =>
      !closest || showroom.distanceKm < closest.distanceKm ? showroom : closest,
    undefined,
  );
  return { bestPrice, worstPrice, verifiedCount, nearest };
}
