"use client";

import { useQuery } from "@tanstack/react-query";

import { coverageQuery } from "@/services/fairquote";

const SHOWN_CARS = 4;

/** Where we do have checked prices, so an empty answer isn't a dead end. */
export function CoverageNote() {
  const { data } = useQuery(coverageQuery());
  if (!data) return null;
  const quoted = data.cars.filter((car) => car.quotes > 0);
  return (
    <div className="mt-6 max-w-md space-y-1 text-center text-xs text-muted-foreground">
      {quoted.length > 0 ? (
        <p>
          Showroom quotes today:{" "}
          {quoted
            .slice(0, SHOWN_CARS)
            .map((car) => `${car.name} (${String(car.quotes)})`)
            .join(", ")}
          {quoted.length > SHOWN_CARS && ` and ${String(quoted.length - SHOWN_CARS)} more cars`}.
        </p>
      ) : (
        <p>No showroom has a checked quote today.</p>
      )}
    </div>
  );
}
