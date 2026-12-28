import { ArrowLeft, Clock, MapPin, Navigation, Phone, RefreshCw, Store } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageGuide } from "@/components/shared/page-guide";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { anyPhoto, compareHref } from "@/features/cars";
import type { ShowroomProfile } from "@/services/fairquote";
import type { ShowroomPageState } from "../hooks/use-showroom-page";
import { directionsHref } from "../lib/directions";
import { sayDistance } from "@/lib/format";
import { OfferCard } from "./offer-card";

/** With its library, after the page: the prices come first. */
const PinsMap = dynamic(() => import("@/components/shared/pins-map"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-64 animate-pulse rounded-xl bg-muted" />,
});

/** One showroom: where it is, how to reach it, and its price for each car next to the fair one. */
export function ShowroomView({ state }: { state: ShowroomPageState }) {
  const { showroom, distanceKm, offers, purchase } = state;
  const photos = anyPhoto(offers.map(({ car }) => car));
  if (state.unknown) {
    return (
      <EmptyState
        icon={Store}
        title="We don’t list this showroom"
        description="It may have closed, or the address of this page is wrong."
        action={
          <Button asChild>
            <Link href={state.link(routes.showrooms)}>See showrooms near you</Link>
          </Button>
        }
      />
    );
  }
  if (state.error) {
    return (
      <div role="alert">
        <EmptyState
          icon={RefreshCw}
          title="This showroom didn’t load"
          description={state.error.message}
          action={<Button onClick={state.retry}>Try again</Button>}
        />
      </div>
    );
  }
  if (state.loading || !showroom) return <CardSkeleton label="Loading the showroom…" />;

  return (
    <>
      <section className="band -mt-6 pb-10 pt-4 sm:-mt-10 sm:pb-12 sm:pt-6">
        <Link
          href={state.link(routes.showrooms)}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden /> All showrooms
        </Link>
        <div className="mt-2 grid items-center gap-8 lg:grid-cols-2 lg:gap-12 [&>*]:min-w-0">
          <About showroom={showroom} distanceKm={distanceKm} />
          <Where showroom={showroom} />
        </div>
      </section>

      <PageGuide className="mt-6" />
      <section aria-labelledby="prices" className="mt-10">
        <h2 id="prices" className="font-display text-2xl sm:text-[1.75rem]">
          Cars with a price here
        </h2>
        {offers.length === 0 ? (
          <div className="mt-5">
            <EmptyState
              icon={Store}
              title="No checked price from this showroom yet"
              description="Look up the fair price of a car first, then ask them for a quote."
              action={
                <Button asChild variant="outline">
                  <Link
                    href={state.link(`${routes.cars}?brand=${encodeURIComponent(showroom.brand)}`)}
                  >
                    {showroom.brand} cars
                  </Link>
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <p className="mt-1.5 text-muted-foreground">
              On the road in {state.placeName}, each next to the fair price.
            </p>
            <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {offers.map((offer) => (
                <li key={offer.price.offerId} className="grid min-w-0">
                  <OfferCard
                    offer={offer}
                    showroom={showroom}
                    purchase={purchase}
                    photos={photos}
                    link={state.link}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl bg-accent p-5 sm:px-6">
        <p className="min-w-0 flex-[1_1_24rem]">
          <strong>Looking at another brand too?</strong> Put a {showroom.brand} next to any other
          car.
        </p>
        <Button asChild className="h-12 px-6 text-base font-bold">
          <Link
            href={state.link(
              offers[0] ? compareHref([offers[0].car.variant.id]) : routes.compareCars,
            )}
          >
            Compare brands
          </Link>
        </Button>
      </div>
    </>
  );
}

function About({ showroom, distanceKm }: { showroom: ShowroomProfile; distanceKm: number | null }) {
  const { address, area, pincode, openingHours, contact, location } = showroom;
  return (
    <div className="space-y-4">
      <h1 className="font-display text-[1.75rem] leading-[1.1] sm:text-[2.4rem]">
        {showroom.name}
      </h1>
      <ul className="space-y-1.5">
        <li className="flex gap-2.5">
          <MapPin className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
          <span>
            {[address, !address.includes(area) && area, !address.includes(pincode) && pincode]
              .filter(Boolean)
              .join(", ")}
            {distanceKm !== null && (
              <strong className="block font-semibold">{sayDistance(distanceKm)} from you</strong>
            )}
          </span>
        </li>
        {openingHours && (
          <li className="flex gap-2.5">
            <Clock className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
            {openingHours}
          </li>
        )}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button asChild className="h-12 px-5 text-base font-bold">
          <a href={`tel:${contact.phone}`}>
            <Phone aria-hidden /> Call {contact.phone}
          </a>
        </Button>
        <Button
          asChild
          variant="outline"
          className="h-12 border-2 border-ink px-5 text-base font-bold"
        >
          <a href={directionsHref(location)} target="_blank" rel="noopener noreferrer">
            <Navigation aria-hidden /> Directions
          </a>
        </Button>
      </div>
    </div>
  );
}

function Where({ showroom: { id, name, location } }: { showroom: ShowroomProfile }) {
  const pins = useMemo(() => [{ id, label: name, ...location }], [id, name, location]);
  return <PinsMap title={`Map: ${name}`} pins={pins} className="h-64 rounded-xl border lg:h-72" />;
}
