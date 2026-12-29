import Link from "next/link";

import { routes } from "@/config/navigation";
import { showroomHref } from "@/features/showrooms";
import type { HomePageState } from "../hooks/use-home-page";

/** As many as a driver can read in passing. */
const LINES = 4;

/** The distances to the nearest showrooms, as a road sign gives them: the place, then the kilometres. */
export function DistanceBoard({
  showrooms,
  placeName,
}: {
  showrooms: HomePageState["showrooms"];
  placeName: string;
}) {
  return (
    <section aria-labelledby="distances" className="lg:border-l-[3px] lg:border-white/90 lg:pl-12">
      <h2 id="distances" className="text-lg font-semibold text-white/90">
        From {placeName}
      </h2>
      <ul className="mt-2">
        {showrooms.slice(0, LINES).map(({ nearby: { showroom, distanceKm } }) => (
          <li key={showroom.id} className="max-sm:[&:nth-child(n+3)]:hidden">
            <Link
              href={showroomHref(showroom.id)}
              className="group flex items-baseline justify-between gap-5 py-2 focus-visible:outline-white sm:py-2.5"
            >
              <span className="min-w-0">
                <span className="font-display block text-lg leading-tight group-hover:underline sm:text-2xl">
                  {showroom.name}
                </span>
                <span className="text-sm text-white/80">
                  {showroom.brand}, {showroom.area}
                </span>
              </span>
              <span className="font-display shrink-0 text-xl tabular-nums sm:text-3xl">
                {distanceKm < 1 ? "<1" : distanceKm}
                <span className="text-base sm:text-lg"> km</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href={routes.showrooms}
        className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4 focus-visible:outline-white"
      >
        {showrooms.length > 1 ? `All ${String(showrooms.length)} showrooms` : "Showrooms near you"}
      </Link>
    </section>
  );
}
