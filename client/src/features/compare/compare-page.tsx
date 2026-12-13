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
import { startTransition, useEffect, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { SourceNote } from "@/components/shared/source-note";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatLakhs, formatRupees } from "@/lib/format";
import { scrollBehavior } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { workspaceActions } from "@/providers/workspace-store";
import {
  demoLocation,
  getShowroomComparison,
  samplePincode,
  type ShowroomComparison,
} from "@/services/fairquote";
import { CompareFilters, type ViewMode } from "./components/compare-filters";
import { ShowroomRow } from "./components/showroom-row";
import { ShowroomMap } from "./components/showroom-map";

const DEFAULT_RADIUS_KM = 20;

/** Names the request for a set of inputs, so a late response for old inputs is ignored. */
const keyFor = (variantId: string, radiusKm: number, attempt: number) =>
  `${variantId}|${radiusKm}|${attempt}`;

type ComparePageProps = {
  /** The default comparison, fetched on the server so the list is in the first paint. */
  initialData: ShowroomComparison;
};

export function ComparePage({ initialData }: ComparePageProps) {
  const [variantId, setVariantId] = useState(initialData.variant.id);
  const [radiusKm, setRadiusKm] = useState(initialData.radiusKm);
  const [view, setView] = useState<ViewMode>("list");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState({
    key: keyFor(initialData.variant.id, initialData.radiusKm, 0),
    data: initialData,
  });
  const [failedKey, setFailedKey] = useState<string | null>(null);

  // Opening the comparison counts as the "compare showrooms" step on the dashboard.
  useEffect(() => workspaceActions.markCompared(), []);

  const requestKey = keyFor(variantId, radiusKm, attempt);
  const needsFetch = loaded.key !== requestKey;

  useEffect(() => {
    if (!needsFetch) return;
    let active = true;
    getShowroomComparison({ variantId, radiusKm })
      .then((result) => active && setLoaded({ key: requestKey, data: result }))
      .catch(() => active && setFailedKey(requestKey));
    return () => {
      active = false;
    };
  }, [needsFetch, variantId, radiusKm, requestKey]);

  // Keep showing the last result while the next one loads, dimmed, instead of a skeleton.
  const failed = failedKey === requestKey;
  const refreshing = needsFetch && !failed;
  const data = loaded.data;

  const showrooms = data.showrooms;
  const bestPrice = showrooms[0]?.effectivePrice ?? 0;
  const worstPrice = showrooms.at(-1)?.effectivePrice ?? bestPrice;
  const verifiedCount = showrooms.filter((showroom) => showroom.confidence === "verified").length;
  const nearest = showrooms.reduce<(typeof showrooms)[number] | undefined>(
    (closest, showroom) =>
      !closest || showroom.distanceKm < closest.distanceKm ? showroom : closest,
    undefined,
  );

  const selectFromMap = (showroomId: string) => {
    setView("list");
    setExpanded(showroomId);
    requestAnimationFrame(() =>
      document
        .getElementById(`showroom-${showroomId}`)
        ?.scrollIntoView({ behavior: scrollBehavior(), block: "center" }),
    );
  };

  return (
    <>
      <PageHeader
        title="Showrooms"
        description={`On-road prices for the same car at dealers near ${samplePincode}, ${demoLocation.label}. Verified quotes and estimates are always labelled.`}
      />
      {showrooms.length > 0 && (
        <StatGrid className="mb-6">
          <StatTile
            icon={TrendingDown}
            tone="success"
            label="Lowest price"
            value={formatLakhs(bestPrice)}
            hint={showrooms[0]?.name}
          />
          <StatTile
            icon={TrendingUp}
            tone="warning"
            label="Price spread"
            value={formatRupees(worstPrice - bestPrice)}
            hint="Cheapest to dearest"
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
        variantId={variantId}
        radiusKm={radiusKm}
        view={view}
        onVariantChange={(next) => startTransition(() => setVariantId(next))}
        onRadiusChange={(next) => startTransition(() => setRadiusKm(next))}
        onViewChange={setView}
      />

      {failed && (
        <EmptyState
          icon={RefreshCw}
          title="Nearby prices didn’t load"
          description="Something went wrong fetching showroom quotes. Please try again."
          action={<Button onClick={() => setAttempt((count) => count + 1)}>Try again</Button>}
        />
      )}

      {!failed && showrooms.length === 0 && (
        <EmptyState
          icon={Store}
          title="No showrooms in this radius"
          description="Try widening the distance to see more dealers."
          action={
            <Button variant="outline" onClick={() => setRadiusKm(DEFAULT_RADIUS_KM)}>
              Show within 20 km
            </Button>
          }
        />
      )}

      {!failed && showrooms.length > 0 && (
        <div
          aria-busy={refreshing}
          className={cn(
            "grid items-start gap-6 transition-opacity duration-150 lg:grid-cols-[1fr_300px] [&>*]:min-w-0",
            refreshing && "opacity-60",
          )}
        >
          {view === "list" ? (
            <SectionCard
              id="showroom-board"
              icon={Store}
              title={`${String(showrooms.length)} ${showrooms.length === 1 ? "showroom" : "showrooms"} near you`}
              description={`${data.variant.name} · cheapest first`}
              bodyClassName="p-0 sm:p-0"
            >
              <ol className="divide-y">
                {showrooms.map((showroom, index) => (
                  <ShowroomRow
                    key={showroom.id}
                    rank={index + 1}
                    showroom={showroom}
                    bestPrice={bestPrice}
                    worstPrice={worstPrice}
                    expanded={expanded === showroom.id}
                    onToggle={() => setExpanded(expanded === showroom.id ? null : showroom.id)}
                  />
                ))}
              </ol>
            </SectionCard>
          ) : (
            <ShowroomMap showrooms={showrooms} radiusKm={radiusKm} onSelect={selectFromMap} />
          )}
          <aside className="lg:sticky lg:top-24">
            <SectionCard
              id="about-prices"
              icon={Info}
              tone="neutral"
              title="About these prices"
              description={`Within ${String(radiusKm)} km of ${samplePincode}`}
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
        Prices are demo estimates and sample proformas. Always confirm the final itemised proforma
        with each showroom.
      </InfoNote>
    </>
  );
}
