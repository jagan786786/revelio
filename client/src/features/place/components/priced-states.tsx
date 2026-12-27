"use client";

import { useQuery } from "@tanstack/react-query";

import { statesQuery } from "@/services/fairquote";

/** Where we do have checked prices, so an empty answer isn't a dead end. */
export function PricedStates() {
  const { data } = useQuery(statesQuery());
  const priced = data?.filter((state) => state.carsPriced > 0) ?? [];
  if (priced.length === 0) return null;
  return (
    <p className="mt-6 text-center text-xs text-muted-foreground">
      Checked prices so far:{" "}
      {priced
        .map(
          ({ name, carsPriced }) =>
            `${name} (${String(carsPriced)} ${carsPriced === 1 ? "car" : "cars"})`,
        )
        .join(", ")}
      .
    </p>
  );
}
