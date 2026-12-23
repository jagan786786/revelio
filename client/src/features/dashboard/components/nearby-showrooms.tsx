import { ArrowRight, Store } from "lucide-react";
import Link from "next/link";

import { SectionCard } from "@/components/shared/section-card";
import { routes } from "@/config/navigation";
import { formatLakhs } from "@/lib/format";
import type { NearbyShowrooms as Nearby } from "@/features/purchase";
import { purchaseHref } from "@/lib/purchase-link";
import type { FairPriceInput } from "@/services/fairquote";
import { Button } from "@/components/ui/button";
import { ConfidenceBadge } from "@/components/shared/confidence-badge";

type NearbyShowroomsProps = { nearby: Nearby; purchase: FairPriceInput };

export function NearbyShowrooms({ nearby, purchase }: NearbyShowroomsProps) {
  // The Showrooms page has the rest, and the quotes that leave something out.
  const showrooms = nearby.showrooms.filter((showroom) => showroom.complete).slice(0, 3);

  return (
    <SectionCard
      id="nearby-showrooms"
      icon={Store}
      tone="success"
      title="Cheapest showrooms nearby"
      description="Same car, ranked by on-road price."
      aside={
        <Link
          href={purchaseHref(routes.compare, purchase)}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          All
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      }
      bodyClassName="py-1"
    >
      {showrooms.length === 0 && (
        <div role="status" className="space-y-3 py-4 text-sm text-muted-foreground">
          <p>{nearby.note}</p>
          {nearby.status === "failed" && (
            <Button size="sm" variant="outline" onClick={nearby.retry}>
              Try again
            </Button>
          )}
        </div>
      )}
      <ul className="divide-y">
        {showrooms.map((showroom) => (
          <li key={showroom.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{showroom.name}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {showroom.area} · {showroom.distanceKm} km
                <ConfidenceBadge showroom={showroom} />
              </p>
            </div>
            <p className="shrink-0 font-bold tabular-nums">{formatLakhs(showroom.price)}</p>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
