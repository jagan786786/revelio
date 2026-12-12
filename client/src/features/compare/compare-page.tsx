"use client";

import { ArrowRight, CircleHelp, RefreshCw, ShieldCheck, Store } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { SourceNote } from "@/components/shared/source-note";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/config/navigation";
import {
  defaultVariantId,
  demoLocation,
  getShowroomComparison,
  samplePincode,
  type ShowroomComparison,
} from "@/services/fairquote";
import { CompareFilters, type ViewMode } from "./components/compare-filters";
import { ShowroomRow } from "./components/showroom-row";
import { ShowroomMap } from "./components/showroom-map";

type Status = "loading" | "ready" | "error";

export function ComparePage() {
  const [variantId, setVariantId] = useState(defaultVariantId);
  const [radiusKm, setRadiusKm] = useState(20);
  const [view, setView] = useState<ViewMode>("list");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data: ShowroomComparison } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);

  // Names the request the current inputs ask for, so a response that lands after the
  // inputs changed is discarded instead of overwriting fresher state.
  const requestKey = `${variantId}|${radiusKm}|${attempt}`;

  useEffect(() => {
    let active = true;
    getShowroomComparison({ variantId, radiusKm })
      .then((result) => active && setLoaded({ key: requestKey, data: result }))
      .catch(() => active && setFailedKey(requestKey));
    return () => {
      active = false;
    };
  }, [variantId, radiusKm, requestKey]);

  // Derived while rendering, so changing an input shows the loading state in the same
  // render instead of through a setState inside the effect.
  const data = loaded?.key === requestKey ? loaded.data : null;
  const status: Status = data ? "ready" : failedKey === requestKey ? "error" : "loading";

  const showrooms = data?.showrooms ?? [];
  const bestPrice = showrooms[0]?.effectivePrice ?? 0;

  const selectFromMap = (showroomId: string) => {
    setView("list");
    setExpanded(showroomId);
    requestAnimationFrame(() =>
      document
        .getElementById(`showroom-${showroomId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" }),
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
        onVariantChange={setVariantId}
        onRadiusChange={setRadiusKm}
        onViewChange={setView}
      />

      {status === "loading" && (
        <div role="status" aria-label="Finding nearby prices" className="space-y-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-36 rounded-xl" />
          ))}
        </div>
      )}

      {status === "error" && (
        <EmptyState
          icon={RefreshCw}
          title="Nearby prices didn’t load"
          description="Something went wrong fetching showroom quotes. Please try again."
          action={<Button onClick={() => setAttempt((count) => count + 1)}>Try again</Button>}
        />
      )}

      {status === "ready" && showrooms.length === 0 && (
        <EmptyState
          icon={Store}
          title="No showrooms in this radius"
          description="Try widening the distance to see more dealers."
          action={
            <Button variant="outline" onClick={() => setRadiusKm(20)}>
              Show within 20 km
            </Button>
          }
        />
      )}

      {status === "ready" && showrooms.length > 0 && (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_300px]">
          {view === "list" ? (
            <section aria-labelledby="showroom-board">
              <div className="mb-3 flex items-baseline justify-between gap-4">
                <h2 id="showroom-board" className="text-lg font-bold">
                  {showrooms.length} showrooms near you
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
            <p className="mt-2 font-bold">{data?.variant.name}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Within {radiusKm} km of {samplePincode}
            </p>
            <InfoNote icon={ShieldCheck} tone="success" className="mt-4">
              Verified proformas show their date. Estimates come from recent dealer patterns and are
              always labelled.
            </InfoNote>
            {data && <SourceNote>{data.sourceNote}</SourceNote>}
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
