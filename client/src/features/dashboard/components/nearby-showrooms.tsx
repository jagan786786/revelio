import { ArrowRight, Store } from "lucide-react";
import Link from "next/link";

import { SectionCard } from "@/components/shared/section-card";
import { routes } from "@/config/navigation";
import { formatLakhs } from "@/lib/format";
import { rankShowrooms } from "@/services/fairquote";
import { ConfidenceBadge } from "@/features/compare/components/confidence-badge";

export function NearbyShowrooms({ variantId }: { variantId: string }) {
  const showrooms = rankShowrooms(variantId).slice(0, 3);

  return (
    <SectionCard
      id="nearby-showrooms"
      icon={Store}
      tone="success"
      title="Cheapest showrooms nearby"
      description="Same car, ranked by on-road price."
      aside={
        <Link
          href={routes.compare}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          All
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      }
      bodyClassName="py-1"
    >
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
            <p className="shrink-0 font-bold tabular-nums">
              {formatLakhs(showroom.effectivePrice)}
            </p>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
