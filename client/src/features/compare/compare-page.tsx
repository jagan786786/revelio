"use client";

import { ArrowRight, CircleHelp, RefreshCw, ShieldCheck, Store } from "lucide-react";
import Link from "next/link";
import { startTransition, useEffect, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { SourceNote } from "@/components/shared/source-note";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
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
        title="Compare the price, not just the promise."
        description={`On-road prices near ${samplePincode}, ${demoLocation.label}. Verified proformas and estimates are always labelled.`}
      />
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
            "grid items-start gap-6 transition-opacity duration-150 lg:grid-cols-[1fr_300px]",
            refreshing && "opacity-60",
          )}
        >
          {view === "list" ? (
            <section aria-labelledby="showroom-board">
              <div className="mb-3 flex items-baseline justify-between gap-4">
                <h2 id="showroom-board" className="text-lg font-bold">
                  {showrooms.length} {showrooms.length === 1 ? "showroom" : "showrooms"} near you
                </h2>
                <span className="text-sm text-muted-foreground">Cheapest first</span>
              </div>
              <ol className="paper divide-y divide-dashed">
                {showrooms.map((showroom, index) => (
                  <ShowroomRow
                    key={showroom.id}
                    rank={index + 1}
                    showroom={showroom}
                    bestPrice={bestPrice}
                    expanded={expanded === showroom.id}
                    onToggle={() => setExpanded(expanded === showroom.id ? null : showroom.id)}
                  />
                ))}
              </ol>
            </section>
          ) : (
            <ShowroomMap showrooms={showrooms} radiusKm={radiusKm} onSelect={selectFromMap} />
          )}
          <aside className="rounded-xl border bg-card p-5 lg:sticky lg:top-24">
            <p className="text-sm text-muted-foreground">Selected car</p>
            <p className="mt-2 font-bold">{data.variant.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Within {radiusKm} km of {samplePincode}
            </p>
            <InfoNote icon={ShieldCheck} tone="success" className="mt-4">
              Verified proformas show their date. Estimates come from recent dealer patterns and are
              always labelled.
            </InfoNote>
            <SourceNote>{data.sourceNote}</SourceNote>
            <Link
              href={routes.howWeCalculate}
              className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Price sources <ArrowRight className="size-3" aria-hidden />
            </Link>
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
