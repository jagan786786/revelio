import { Navigation, Phone } from "lucide-react";
import Link from "next/link";

import { KmStone } from "@/components/shared/km-stone";
import { directionsHref } from "../lib/directions";
import { fullAddress, showroomHref } from "../lib/showroom";
import type { NearbyShowroom } from "@/services/fairquote";
import { OpenNow } from "./open-now";

const ACTION =
  "flex min-h-12 items-center justify-center gap-2 px-2 text-sm font-semibold hover:bg-muted focus-visible:outline-offset-[-3px] [&_svg]:size-4 [&_svg]:shrink-0";

/** A showroom with what somebody needs before going there: where, how far, when, and which prices. */
export function ShowroomCard({
  nearby: { showroom, distanceKm, variantIds },
  cars,
  link = (href) => href,
}: {
  nearby: NearbyShowroom;
  /** The names of the cars it has a price for; empty while they load. */
  cars: string[];
  link?: (href: string) => string;
}) {
  const { name, brand, contact, location, openingHours } = showroom;
  const href = link(showroomHref(showroom.id));
  const of = <span className="sr-only"> {name}</span>;
  return (
    <article className="flex flex-col overflow-hidden rounded-xl border bg-card lift">
      <div className="flex flex-1 gap-4 p-5">
        <KmStone km={distanceKm} className="self-start" />
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div>
            <h3 className="text-lg font-bold leading-snug">
              <Link href={href} className="hover:text-primary hover:underline">
                {name}
              </Link>
            </h3>
            <p className="text-sm font-medium">{brand} showroom</p>
          </div>
          <p className="text-sm text-muted-foreground">{fullAddress(showroom)}</p>
          <OpenNow hours={openingHours} className="text-sm" />
          <p className="mt-auto text-sm">
            {variantIds.length === 0 ? (
              <span className="text-muted-foreground">No checked price yet</span>
            ) : (
              <span className="font-semibold text-success">
                {sayPrices(cars, variantIds.length)}
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-3 divide-x border-t">
        <a href={`tel:${contact.phone}`} className={ACTION}>
          <Phone aria-hidden /> <span>Call{of}</span>
        </a>
        <a
          href={directionsHref(location)}
          target="_blank"
          rel="noopener noreferrer"
          className={ACTION}
        >
          <Navigation aria-hidden /> <span>Directions{of}</span>
        </a>
        <Link href={href} className={`${ACTION} bg-accent text-primary hover:bg-accent`}>
          <span>
            {variantIds.length === 0 ? "Details" : "See prices"}
            {of}
          </span>
        </Link>
      </div>
    </article>
  );
}

/** "Prices for the Thar and Nexon", "…and 3 more". */
function sayPrices(cars: string[], count: number): string {
  if (cars.length === 0)
    return count === 1 ? "Price for 1 car" : `Prices for ${String(count)} cars`;
  const [first, second, ...rest] = cars;
  const more = rest.length > 0 ? ` and ${String(rest.length)} more` : "";
  if (!second) return `Price for the ${first!}`;
  return more
    ? `Prices for the ${first!}, ${second}${more}`
    : `Prices for the ${first!} and ${second}`;
}
