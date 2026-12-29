import Link from "next/link";

import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { ShowroomCard } from "@/features/showrooms";
import type { HomePageState } from "../hooks/use-home-page";

const SHOWN = 3;

/** The nearest showrooms, with how to reach them. */
export function NearShowrooms({ state: { showrooms, placeName } }: { state: HomePageState }) {
  if (showrooms.length === 0) return null;
  return (
    <section aria-labelledby="near" className="pt-14 sm:pt-16">
      <h2 id="near" className="font-display text-2xl sm:text-[1.9rem]">
        Showrooms near {placeName}
      </h2>
      <p className="mt-1.5 text-muted-foreground">
        Call, get directions, or see each showroom’s own prices.
      </p>
      <ul className="rail mt-5 gap-5 sm:grid md:grid-cols-2 xl:grid-cols-3">
        {showrooms.slice(0, SHOWN).map(({ nearby, cars }) => (
          <li key={nearby.showroom.id} className="grid min-w-0 md:max-xl:last:hidden">
            <ShowroomCard nearby={nearby} cars={cars} />
          </li>
        ))}
      </ul>
      {showrooms.length > SHOWN && (
        <p className="mt-6 text-center">
          <Button asChild variant="outline" className="h-12 border-2 border-ink px-6 font-bold">
            <Link href={routes.showrooms}>See all {showrooms.length} showrooms</Link>
          </Button>
        </p>
      )}
    </section>
  );
}
