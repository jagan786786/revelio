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
import { cn } from "@/lib/utils";
import type { ShowroomsPageState } from "../hooks/use-showrooms-page";
import { showroomHref } from "../lib/showroom";
import { ShowroomCard } from "./showroom-card";

/** With its library, only for those who open the map. */
const PinsMap = dynamic(() => import("@/components/shared/pins-map"), {
  ssr: false,
  loading: () => <CardSkeleton label="Loading the map…" />,
});

/** The showrooms of every brand around the buyer, nearest first. */
export function ShowroomsView({ state }: { state: ShowroomsPageState }) {
  const { showrooms, brands, brand, placeName } = state;
  const router = useRouter();
  const pins = useMemo(
    () =>
      showrooms.map(({ nearby: { showroom } }) => ({
        ...{ id: showroom.id, label: showroom.name },
        ...showroom.location,
      })),
    [showrooms],
  );
  const every = brands.length > 0;
  return (
    <>
      <PageHeader
        title={placeName ? `Showrooms near ${placeName}` : "Showrooms near you"}
        description={`Every brand within ${String(state.radiusKm)} km, nearest first, with when it is open and how to reach it. Open one to see its price for each car.`}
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
          {[{ name: null, count: state.count }, ...brands].map(({ name, count }) => (
            <button
              key={name ?? "every"}
              type="button"
              aria-pressed={brand === name}
              onClick={() => state.setBrand(name)}
              className={cn(
                "h-11 cursor-pointer rounded-full border bg-card px-4 text-sm font-semibold hover:border-ink",
                brand === name && "border-ink bg-ink text-white",
              )}
            >
              {name ?? "Every brand"} <span className="font-normal opacity-75">{count}</span>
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
        <ol className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {showrooms.map(({ nearby, cars }) => (
            <li key={nearby.showroom.id} className="grid min-w-0">
              <ShowroomCard nearby={nearby} cars={cars} link={state.link} />
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
