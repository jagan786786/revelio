"use client";

import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  CircleHelp,
  Info,
  List,
  Map as MapIcon,
  MapPin,
  MessagesSquare,
  ShieldCheck,
  Store,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { SourceNote } from "@/components/shared/source-note";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { ContactShowroom } from "@/features/enquiries";
import { ReportPrice } from "@/features/price-reports";
import { ShortlistButton } from "@/features/wishlist";
import { CoverageNote, PriceProblem } from "@/features/purchase";
import { formatLakhs, formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import { cn } from "@/lib/utils";
import type { Showroom } from "@/services/fairquote";
import { AlertNotice } from "./alert-notice";
import { BoardSkeleton } from "./board-skeleton";
import { CompareFilters } from "./compare-filters";

import { ShowroomRow } from "./showroom-row";
import { DEFAULT_RADIUS_KM } from "../hooks/use-compare-filters";
import type { ComparePageState } from "../hooks/use-compare-page";

/** With its library, only for those who open the map; it needs a browser to draw in. */
const PinsMap = dynamic(() => import("@/components/shared/pins-map"), {
  ssr: false,
  loading: () => <p className="p-6 text-sm text-muted-foreground">Loading the map…</p>,
});

const NONE: Showroom[] = [];

/**
 * The compare screen, presentational half: renders what useComparePage() worked out and
 * reports clicks back. No fetching, no URL, no storage, so it is tested with plain props.
 */
export function CompareView({ state }: { state: ComparePageState }) {
  const { filters, data, summary, problem, refreshing, retry, expanded, toggle } = state;
  const showrooms = data?.showrooms ?? NONE;
  const { range, verifiedCount, nearest, notListed } = summary;
  const { purchase } = filters;
  const pins = useMemo(
    () =>
      showrooms.flatMap(({ id, name, price, location }) =>
        location ? [{ id, label: `${name}, ${formatLakhs(price)}`, ...location }] : [],
      ),
    [showrooms],
  );
  const mapped = pins.length > 0;
  const onMap = mapped && filters.view === "map";

  return (
    <>
      <PageHeader
        title="Showrooms for one car"
        description={`On-road prices for the same car at dealers near ${purchase.pincode}. Verified quotes and estimates are always labelled.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href={purchaseHref(routes.quoteRequests, purchase)}>
                <MessagesSquare /> Ask for private offers
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={purchaseHref(routes.testDrives, purchase)}>
                <CalendarClock /> Test drive
              </Link>
            </Button>
            <ShortlistButton purchase={purchase} />
          </div>
        }
      />
      {showrooms.length > 0 && (
        <StatGrid className="mb-6">
          <StatTile
            icon={TrendingDown}
            tone="success"
            label="Lowest price"
            value={range ? formatLakhs(range.lowest) : "—"}
            hint={range ? (summary.lowestName ?? "") : "No complete quote yet"}
          />
          <StatTile
            icon={TrendingUp}
            tone="warning"
            label="Price spread"
            value={range ? formatRupees(range.highest - range.lowest) : "—"}
            hint={`Lowest to highest of ${String(range?.completeQuotes ?? 0)} complete quotes`}
          />
          <StatTile
            icon={BadgeCheck}
            label="Verified quotes"
            value={`${String(verifiedCount)} of ${String(showrooms.length)}`}
            hint={notListed > 0 ? "Of those listed" : "The rest are estimates"}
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
        radiusKm={filters.radiusKm}
        onPurchaseChange={filters.setPurchase}
        onRadiusChange={filters.setRadiusKm}
      />

      <AlertNotice alerted={state.alerted} />

      {problem && <PriceProblem error={problem} onRetry={retry} />}

      {!problem && state.loading && <BoardSkeleton />}

      {!problem && data && showrooms.length === 0 && (
        <div className="flex flex-col items-center [&>div:first-child]:w-full">
          <EmptyState
            icon={Store}
            title={
              filters.radiusKm < DEFAULT_RADIUS_KM
                ? "No showrooms in this radius"
                : "No checked quotes near you yet"
            }
            description={
              filters.radiusKm < DEFAULT_RADIUS_KM
                ? "Try widening the distance to see more dealers."
                : `We have no current showroom quote for ${data.variant.name} within ${String(filters.radiusKm)} km of ${purchase.pincode}.`
            }
            action={
              filters.radiusKm < DEFAULT_RADIUS_KM ? (
                <Button variant="outline" onClick={() => filters.setRadiusKm(DEFAULT_RADIUS_KM)}>
                  Show within {DEFAULT_RADIUS_KM} km
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href={routes.showrooms}>Showrooms near you</Link>
                </Button>
              )
            }
          />
          <CoverageNote />
        </div>
      )}

      {!problem && data && showrooms.length > 0 && (
        <div
          aria-busy={refreshing}
          className={cn(
            "grid items-start gap-6 transition-opacity duration-150 lg:grid-cols-[1fr_300px] [&>*]:min-w-0",
            refreshing && "opacity-60",
          )}
        >
          <SectionCard
            id="showroom-board"
            icon={Store}
            title={`${String(data.total)} ${data.total === 1 ? "showroom" : "showrooms"} near you`}
            description={`${data.variant.name} · lowest price first${notListed > 0 ? ` · the first ${String(showrooms.length)} of ${String(data.total)}` : ""}`}
            aside={
              mapped && (
                <SegmentedControl
                  label="Show as"
                  hideLabel
                  value={filters.view}
                  onValueChange={filters.setView}
                  options={[
                    { value: "list", label: "List", icon: List },
                    { value: "map", label: "Map", icon: MapIcon },
                  ]}
                />
              )
            }
            bodyClassName="p-0 sm:p-0"
          >
            {onMap && (
              <PinsMap title="Map of the showrooms" pins={pins} onOpen={state.openInList} />
            )}
            <ol className="divide-y" hidden={onMap}>
              {showrooms.map((showroom, index) => (
                <ShowroomRow
                  key={showroom.id}
                  rank={index + 1}
                  showroom={showroom}
                  range={range}
                  fromAlert={showroom.offerId !== undefined && showroom.offerId === filters.offerId}
                  expanded={expanded === showroom.id}
                  onToggle={() => toggle(showroom.id)}
                  contact={
                    showroom.contact && (
                      <div className="space-y-3">
                        <ContactShowroom showroom={showroom} variant={data.variant} />
                        {showroom.offerId !== undefined && (
                          <ReportPrice
                            subject={{
                              purchase,
                              on: { type: "showroom_quote", offerId: showroom.offerId },
                              amounts: [
                                { code: "total", label: "On-road price", amount: showroom.price },
                              ],
                            }}
                          />
                        )}
                      </div>
                    )
                  }
                />
              ))}
            </ol>
          </SectionCard>
          <aside className="lg:sticky lg:top-24">
            <SectionCard
              id="about-prices"
              icon={Info}
              tone="neutral"
              title="About these prices"
              description={`Within ${String(filters.radiusKm)} km of ${purchase.pincode}`}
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
        Prices come from showroom quotes we collected and date-stamp. One made for another kind of
        buyer has its road tax changed to yours, and says so. Always confirm the final itemised
        proforma with each showroom.
      </InfoNote>
    </>
  );
}
