import { Navigation, Phone } from "lucide-react";
import Link from "next/link";

import { KmStone } from "@/components/shared/km-stone";
import { ROAD_STOP, RoadPiece, RoadStone } from "@/components/shared/road";
import { Button } from "@/components/ui/button";
import { directionsHref, fullAddress, showroomHref } from "@/features/showrooms";
import { formatPhone, formatRupees } from "@/lib/format";
import type { RoadState } from "../hooks/use-road";
import type { Stop } from "../lib/road";

/** The buyer's way to their car: four stones along a road, and the showroom they are dealing with. */
export function BuyingRoad({ road }: { road: RoadState }) {
  const { car, stops, showroom } = road;
  const done = stops.filter(({ status }) => status === "done").length;
  return (
    <section
      aria-labelledby="road"
      aria-busy={road.loading}
      className="overflow-hidden rounded-xl border bg-card"
    >
      <div className="px-5 pt-6 sm:px-8 sm:pt-8">
        <h2 id="road" className="font-display text-[1.4rem] leading-tight sm:text-3xl">
          {car ? car.name : "Your way to a new car"}
        </h2>
        <p className="mt-1 text-muted-foreground">
          {done === stops.length
            ? "All done. Drive safely!"
            : `${String(done)} of 4 stops behind you`}
        </p>
        {road.failed && (
          <p role="alert" className="mt-2 text-sm text-danger">
            Some of this didn’t load.{" "}
            <Button variant="link" className="h-auto p-0" onClick={road.retry}>
              Try again
            </Button>
          </p>
        )}
      </div>
      <ol className="mt-6 px-5 pb-6 sm:px-8 lg:grid lg:grid-cols-4 lg:pb-8">
        {stops.map((stop, index) => (
          <RoadStop
            key={stop.id}
            stop={stop}
            number={index + 1}
            last={index === stops.length - 1}
          />
        ))}
      </ol>
      {showroom && <YourShowroom road={road} showroom={showroom} />}
    </section>
  );
}

function RoadStop({ stop, number, last }: { stop: Stop; number: number; last: boolean }) {
  const { title, detail, status, href, action } = stop;
  const done = status === "done";
  return (
    <li className={ROAD_STOP}>
      <RoadPiece travelled={done} first={number === 1} last={last} />
      <RoadStone number={number} status={status} />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1 lg:pl-6 lg:pr-5">
        <h3 className="text-lg font-bold leading-snug">
          {title}
          <span className="sr-only">
            {done ? " (done)" : status === "next" ? " (next)" : " (not yet)"}
          </span>
        </h3>
        <p className="text-sm text-muted-foreground">{detail}</p>
        {status === "next" ? (
          <Button asChild className="mt-2 h-11 px-5 font-bold">
            <Link href={href}>{action}</Link>
          </Button>
        ) : (
          <Link
            href={href}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            {action}
          </Link>
        )}
      </div>
    </li>
  );
}

function YourShowroom({
  road: { profile, distanceKm },
  showroom: { id, name, price },
}: {
  road: RoadState;
  showroom: NonNullable<RoadState["showroom"]>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4 bg-sign px-5 py-5 text-white sm:px-8">
      {distanceKm !== null && <KmStone km={distanceKm} />}
      <div className="min-w-0 flex-[1_1_16rem]">
        <h3 className="font-display text-xl leading-tight">
          <Link href={showroomHref(id)} className="hover:underline focus-visible:outline-white">
            {name}
          </Link>
        </h3>
        {profile && <p className="mt-0.5 text-sm text-white/85">{fullAddress(profile)}</p>}
        {price !== null && (
          <p className="mt-1 font-semibold">Their price for you: {formatRupees(price)}</p>
        )}
      </div>
      {profile && (
        <div className="flex flex-wrap gap-2.5">
          <Button
            asChild
            className="h-12 bg-white px-5 text-base font-bold text-ink hover:bg-white/90 focus-visible:outline-white"
          >
            <a href={`tel:${profile.contact.phone}`}>
              <Phone aria-hidden /> Call {formatPhone(profile.contact.phone)}
            </a>
          </Button>
          <Button
            asChild
            variant="ghost"
            className="h-12 border-2 border-white px-5 text-base font-bold text-white hover:bg-white/15 hover:text-white focus-visible:outline-white"
          >
            <a href={directionsHref(profile.location)} target="_blank" rel="noopener noreferrer">
              <Navigation aria-hidden /> Directions
            </a>
          </Button>
        </div>
      )}
    </div>
  );
}
