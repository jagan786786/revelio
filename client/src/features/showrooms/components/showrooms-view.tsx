"use client";

import { List, Map as MapIcon, RefreshCw, Store } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { sayDistance } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { NearbyShowroom } from "@/services/fairquote";
import type { ShowroomsPageState } from "../hooks/use-showrooms-page";

/** With its library, only for those who open the map. */
const PinsMap = dynamic(() => import("@/components/shared/pins-map"), {
  ssr: false,
  loading: () => <CardSkeleton label="Loading the map…" />,
});
const showroomHref = (id: string) => `${routes.showrooms}/${encodeURIComponent(id)}`;

/** The showrooms of every brand around the buyer, nearest first. */
export function ShowroomsView({ state }: { state: ShowroomsPageState }) {
  const { showrooms, brands, brand, placeName } = state;
  const router = useRouter();
  const pins = useMemo(
    () =>
      showrooms.map(({ showroom: { id, name, location } }) => ({ id, label: name, ...location })),
    [showrooms],
  );
  const every = brands.length > 0;
  return (
    <>
      <PageHeader
        title={placeName ? `Showrooms near ${placeName}` : "Showrooms near you"}
        description={`Every brand within ${String(state.radiusKm)} km, nearest first. Open one to see what it charges for each car.`}
        actions={
          every && (
            <SegmentedControl
              label="Show as"
              hideLabel
              value={state.view}
              onValueChange={state.setView}
              options={[
                { value: "list", label: "List", icon: List },
                { value: "map", label: "Map", icon: MapIcon },
              ]}
            />
          )
        }
      />
      {state.loading && <CardSkeleton label="Loading showrooms…" />}
      {state.error && (
        <div role="alert">
          <EmptyState
            icon={RefreshCw}
            title="Showrooms didn’t load"
            description={state.error.message}
            action={<Button onClick={state.retry}>Try again</Button>}
          />
        </div>
      )}
      {!state.loading && !state.error && !every && (
        <EmptyState
          icon={Store}
          title="No showroom listed near you yet"
          description="We add showrooms one by one, with an address we have checked."
          action={
            <Button asChild variant="outline">
              <Link href={state.link(routes.cars)}>See all cars</Link>
            </Button>
          }
        />
      )}
      {every && (
        <div role="group" aria-label="Brand" className="mb-6 flex flex-wrap gap-2">
          {[null, ...brands].map((one) => (
            <button
              key={one ?? "every"}
              type="button"
              aria-pressed={brand === one}
              onClick={() => state.setBrand(one)}
              className={cn(
                "h-11 cursor-pointer rounded-full border bg-card px-4 text-sm font-semibold hover:border-ink",
                brand === one && "border-ink bg-ink text-white",
              )}
            >
              {one ?? "Every brand"}
            </button>
          ))}
        </div>
      )}
      {every && showrooms.length === 0 && (
        <EmptyState
          icon={Store}
          title={`No ${brand ?? ""} showroom near you yet`}
          description="Look at the other brands, or come back later: we keep adding showrooms."
          action={
            <Button variant="outline" onClick={() => state.setBrand(null)}>
              Show every brand
            </Button>
          }
        />
      )}
      {showrooms.length > 0 && state.view === "map" && (
        <PinsMap
          title="Map of the showrooms"
          pins={pins}
          onOpen={(id) => router.push(state.link(showroomHref(id)))}
          className="rounded-xl border"
        />
      )}
      {state.view === "list" && (
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {showrooms.map((one) => (
            <li key={one.showroom.id} className="grid min-w-0">
              <ShowroomCard nearby={one} href={state.link(showroomHref(one.showroom.id))} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function ShowroomCard({
  nearby: { showroom, distanceKm, variantIds },
  href,
}: {
  nearby: NearbyShowroom;
  href: string;
}) {
  const cars = variantIds.length;
  return (
    <Link
      href={href}
      className="group flex flex-col gap-3 rounded-xl border bg-card p-5 transition-shadow hover:shadow-[0_14px_30px_-16px_rgba(16,34,61,0.45)]"
    >
      <span className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted-foreground">{showroom.brand}</span>
        <span className="font-semibold tabular-nums">{sayDistance(distanceKm)}</span>
      </span>
      <span className="text-lg font-bold leading-snug group-hover:text-primary">
        {showroom.name}
      </span>
      <span className="text-sm text-muted-foreground">
        {showroom.area}
        {showroom.openingHours && (
          <>
            <br />
            {showroom.openingHours}
          </>
        )}
      </span>
      <span className={cn("mt-auto text-sm font-semibold", cars > 0 && "text-success")}>
        {cars === 0 && "No checked price yet"}
        {cars === 1 && "Price for 1 car"}
        {cars > 1 && `Prices for ${String(cars)} cars`}
      </span>
    </Link>
  );
}
