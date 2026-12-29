import {
  ArrowLeft,
  Globe,
  Mail,
  MessageCircle,
  Navigation,
  Phone,
  RefreshCw,
  Store,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { KmStone } from "@/components/shared/km-stone";
import { PageGuide } from "@/components/shared/page-guide";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { anyPhoto, compareHref } from "@/features/cars";
import { formatPhone } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShowroomProfile } from "@/services/fairquote";
import type { ShowroomPageState } from "../hooks/use-showroom-page";
import { directionsHref } from "../lib/directions";
import { fullAddress } from "../lib/showroom";
import { OfferCard } from "./offer-card";
import { OpenNow } from "./open-now";
import { ShowroomCard } from "./showroom-card";

/** With its library, after the page: the prices come first. */
const PinsMap = dynamic(() => import("@/components/shared/pins-map"), {
  ssr: false,
  loading: () => <div aria-hidden className="h-64 animate-pulse rounded-xl bg-muted" />,
});

const MAIN = "h-12 px-5 text-base font-bold";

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
      <section className="sign-band pb-24 pt-4 first:-mt-6 sm:pt-6 sm:first:-mt-10">
        <Link
          href={state.link(routes.showrooms)}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-white hover:underline focus-visible:outline-white"
        >
          <ArrowLeft className="size-4" aria-hidden /> All showrooms
        </Link>
        <div className="mt-3 flex items-center gap-4 sm:gap-6">
          {distanceKm !== null && <KmStone km={distanceKm} className="sm:scale-110" />}
          <div className="min-w-0">
            <h1 className="font-display text-[1.75rem] leading-[1.1] sm:text-[2.6rem]">
              {showroom.name}
            </h1>
            <p className="mt-1.5 text-white/90 sm:text-lg">
              {showroom.brand} showroom in {showroom.area}
            </p>
          </div>
        </div>
      </section>
      <div className="relative -mt-16 grid overflow-hidden rounded-xl border bg-card lg:grid-cols-[1.1fr_1fr] [&>*]:min-w-0">
        <About showroom={showroom} />
        <Where showroom={showroom} />
      </div>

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

      {state.others.length > 0 && (
        <section aria-labelledby="others" className="mt-12">
          <h2 id="others" className="font-display text-2xl sm:text-[1.75rem]">
            Other {showroom.brand} showrooms near you
          </h2>
          <ul className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {state.others.map(({ nearby, cars }) => (
              <li key={nearby.showroom.id} className="grid min-w-0">
                <ShowroomCard nearby={nearby} cars={cars} link={state.link} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function About({ showroom }: { showroom: ShowroomProfile }) {
  const { openingHours, contact, location } = showroom;
  const { phone, whatsapp, email, website } = contact;
  const outside = { target: "_blank", rel: "noopener noreferrer" } as const;
  return (
    <div className="flex flex-col gap-6 p-5 sm:p-7">
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 [&>*]:min-w-0">
        <div className="sm:col-span-2">
          <dt className="text-sm text-muted-foreground">Address</dt>
          <dd className="font-medium">{fullAddress(showroom)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Opening hours</dt>
          <dd>{openingHours ? <OpenNow hours={openingHours} /> : "Not known yet. Call first."}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">Phone</dt>
          <dd className="font-medium tabular-nums">{formatPhone(phone)}</dd>
        </div>
      </dl>
      <div className="mt-auto flex flex-wrap gap-2.5">
        <Button asChild className={MAIN}>
          <a href={`tel:${phone}`}>
            <Phone aria-hidden /> Call
          </a>
        </Button>
        <Button asChild variant="outline" className={cn(MAIN, "border-2 border-ink")}>
          <a href={directionsHref(location)} {...outside}>
            <Navigation aria-hidden /> Directions
          </a>
        </Button>
        {whatsapp && (
          <Button asChild variant="outline" className={MAIN}>
            <a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`} {...outside}>
              <MessageCircle aria-hidden /> WhatsApp
            </a>
          </Button>
        )}
        {email && (
          <Button asChild variant="outline" className={MAIN}>
            <a href={`mailto:${email}`}>
              <Mail aria-hidden /> Email
            </a>
          </Button>
        )}
        {website && (
          <Button asChild variant="outline" className={MAIN}>
            <a href={website} {...outside}>
              <Globe aria-hidden /> Website
            </a>
          </Button>
        )}
      </div>
    </div>
  );
}

function Where({ showroom: { id, name, location } }: { showroom: ShowroomProfile }) {
  const pins = useMemo(() => [{ id, label: name, ...location }], [id, name, location]);
  return (
    <PinsMap
      title={`Map: ${name}`}
      pins={pins}
      className="h-64 border-t lg:h-full lg:min-h-80 lg:border-l lg:border-t-0"
    />
  );
}
