"use client";

import {
  ArrowRight,
  BadgeCheck,
  CircleHelp,
  Info,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Store,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { SourceNote } from "@/components/shared/source-note";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { ContactShowroom } from "@/features/enquiries";
import { formatLakhs, formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import { cn } from "@/lib/utils";
import { BoardSkeleton } from "./board-skeleton";
import { CompareFilters } from "./compare-filters";

import { ShowroomRow } from "./showroom-row";
import { ShowroomMap } from "./showroom-map";
import { DEFAULT_RADIUS_KM } from "../hooks/use-compare-filters";
import type { ComparePageState } from "../hooks/use-compare-page";

/**
 * The compare screen, presentational half: renders what useComparePage() worked out and
 * reports clicks back. No fetching, no URL, no storage, so it is tested with plain props.
 */
export function CompareView({ state }: { state: ComparePageState }) {
  const { filters, data, origin, summary, failed, refreshing, retry, expanded, toggle } = state;
  const { selectFromMap } = state;
  const showrooms = data?.showrooms ?? [];
  const { lowest, highest, verifiedCount, nearest } = summary;
  const { purchase } = filters;

  return (
    <>
      <PageHeader
        title="Showrooms"
        description={`On-road prices for the same car at dealers near ${origin.label}. Verified quotes and estimates are always labelled.`}
      />
      {showrooms.length > 0 && (
        <StatGrid className="mb-6">
          <StatTile
            icon={TrendingDown}
            tone="success"
            label="Lowest price"
            value={lowest ? formatLakhs(lowest.price) : "—"}
            hint={lowest?.name ?? "No complete quote yet"}
          />
          <StatTile
            icon={TrendingUp}
            tone="warning"
            label="Price spread"
            value={lowest && highest ? formatRupees(highest.price - lowest.price) : "—"}
            hint="Lowest to highest, complete quotes"
          />
          <StatTile
            icon={BadgeCheck}
            label="Verified quotes"
            value={`${String(verifiedCount)} of ${String(showrooms.length)}`}
            hint="The rest are estimates"
          />
          <StatTile
            icon={MapPin}
            tone="neutral"
            label="Nearest"
            value={nearest ? `${String(nearest.distanceKm)} km` : "—"}
            hint={nearest?.name}
          />
        </StatGrid>
      )}
      <CompareFilters
        variants={state.variants}
        purchase={purchase}
        fixedPlace={!state.live}
        radiusKm={filters.radiusKm}
        view={filters.view}
        onPurchaseChange={filters.setPurchase}
        onRadiusChange={filters.setRadiusKm}
        onViewChange={filters.setView}
      />

      {state.live && purchase.ownerType !== "individual" && showrooms.length > 0 && (
        <InfoNote icon={Info} className="mb-6 rounded-lg border bg-card p-3">
          Showrooms quoted these prices for a first car. Bought {boughtAs[purchase.ownerType]}, road
          tax is higher, so expect to pay more than shown.{" "}
          <Link href={routes.calculator} className="font-semibold text-primary hover:underline">
            See your fair price
          </Link>
        </InfoNote>
      )}

      {failed && (
        <EmptyState
          icon={RefreshCw}
          title="Nearby prices didn’t load"
          description="Something went wrong fetching showroom quotes. Please try again."
          action={<Button onClick={retry}>Try again</Button>}
        />
      )}

      {!failed && state.loading && <BoardSkeleton />}

      {!failed && data && showrooms.length === 0 && (
        <EmptyState
          icon={Store}
          title="No showrooms in this radius"
          description="Try widening the distance to see more dealers."
          action={
            <Button variant="outline" onClick={() => filters.setRadiusKm(DEFAULT_RADIUS_KM)}>
              Show within 20 km
            </Button>
          }
        />
      )}

      {!failed && data && showrooms.length > 0 && (
        <div
          aria-busy={refreshing}
          className={cn(
            "grid items-start gap-6 transition-opacity duration-150 lg:grid-cols-[1fr_300px] [&>*]:min-w-0",
            refreshing && "opacity-60",
          )}
        >
          {filters.view === "list" ? (
            <SectionCard
              id="showroom-board"
              icon={Store}
              title={`${String(showrooms.length)} ${showrooms.length === 1 ? "showroom" : "showrooms"} near you`}
              description={`${data.variant.name} · lowest price first`}
              bodyClassName="p-0 sm:p-0"
            >
              <ol className="divide-y">
                {showrooms.map((showroom, index) => (
                  <ShowroomRow
                    key={showroom.id}
                    rank={index + 1}
                    showroom={showroom}
                    lowestPrice={lowest?.price ?? null}
                    highestPrice={highest?.price ?? null}
                    expanded={expanded === showroom.id}
                    onToggle={() => toggle(showroom.id)}
                    contact={
                      showroom.contact && (
                        <ContactShowroom showroom={showroom} variant={data.variant} />
                      )
                    }
                  />
                ))}
              </ol>
            </SectionCard>
          ) : (
            <ShowroomMap
              showrooms={showrooms}
              radiusKm={filters.radiusKm}
              onSelect={selectFromMap}
            />
          )}
          <aside className="lg:sticky lg:top-24">
            <SectionCard
              id="about-prices"
              icon={Info}
              tone="neutral"
              title="About these prices"
              description={`Within ${String(filters.radiusKm)} km of ${origin.pincode}`}
            >
              <InfoNote icon={ShieldCheck} tone="success">
                Verified quotes are real proformas and show their date. Estimates come from recent
                dealer patterns.
              </InfoNote>
              <SourceNote>{data.sourceNote}</SourceNote>
              <Link
                href={routes.howWeCalculate}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                Price sources <ArrowRight className="size-3" aria-hidden />
              </Link>
            </SectionCard>
          </aside>
        </div>
      )}

      <InfoNote icon={CircleHelp} className="mt-8">
        {state.live
          ? "Prices come from showroom quotes we collected and date-stamp, for a first car. Always confirm the final itemised proforma with each showroom."
          : "Prices are demo estimates and sample proformas. Always confirm the final itemised proforma with each showroom."}
      </InfoNote>
    </>
  );
}
