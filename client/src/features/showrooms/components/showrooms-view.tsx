"use client";

import { Clock, List, Map as MapIcon, RefreshCw, Store } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, type ReactNode } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { SignHeader } from "@/components/shared/sign-header";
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
      <SignHeader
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
              <Link href={routes.location}>Change location</Link>
            </Button>
          }
        />
      )}
      {every && (
        <div className="mb-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Chip pressed={state.openOnly} onClick={() => state.setOpenOnly(!state.openOnly)}>
              <span aria-hidden className="size-2.5 rounded-full bg-success ring-2 ring-white" />
              Open now <Count>{state.openCount}</Count>
            </Chip>
            <span aria-hidden className="mx-1 h-6 border-l" />
            <div role="group" aria-label="Brand" className="contents">
              {[{ name: null, count: state.count }, ...brands].map(({ name, count }) => (
                <Chip
                  key={name ?? "every"}
                  pressed={brand === name}
                  onClick={() => state.setBrand(name)}
                >
                  {name ?? "Every brand"} <Count>{count}</Count>
                </Chip>
              ))}
            </div>
          </div>
          {state.openOnly && state.unsure > 0 && (
            <p className="text-sm text-muted-foreground">
              {state.unsure === 1 ? "1 showroom is" : `${String(state.unsure)} showrooms are`} left
              out: we don’t know the hours for sure. Call before you go.
            </p>
          )}
        </div>
      )}
      {every && showrooms.length === 0 && <NoneLeft state={state} />}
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

/** Nothing is left of the list: why, and the way back to it. */
function NoneLeft({ state }: { state: ShowroomsPageState }) {
  const closed = state.openOnly;
  return (
    <EmptyState
      icon={closed ? Clock : Store}
      title={
        closed
          ? `No ${state.brand ? `${state.brand} ` : ""}showroom is open right now`
          : `No ${state.brand ?? ""} showroom near you yet`
      }
      description={
        closed
          ? "Look at the closed ones: each card says when it opens next."
          : "Look at the other brands, or come back later: we keep adding showrooms."
      }
      action={
        <Button
          variant="outline"
          onClick={() => (closed ? state.setOpenOnly(false) : state.setBrand(null))}
        >
          {closed ? "Show closed ones too" : "Show every brand"}
        </Button>
      }
    />
  );
}

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex h-11 cursor-pointer items-center gap-2 rounded-full border bg-card px-4 text-sm font-semibold transition-colors hover:border-ink",
        pressed && "border-ink bg-ink text-white",
      )}
    >
      {children}
    </button>
  );
}
const Count = ({ children }: { children: ReactNode }) => (
  <span className="font-normal opacity-75">{children}</span>
);
