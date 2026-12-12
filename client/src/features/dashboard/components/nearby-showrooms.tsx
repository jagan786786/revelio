import { ArrowRight, Store } from "lucide-react";
import Link from "next/link";

import { Card } from "@/components/ui/card";
import { routes } from "@/config/navigation";
import { formatLakhs } from "@/lib/format";
import { rankShowrooms } from "@/services/fairquote";
import { ConfidenceBadge } from "@/features/compare/components/confidence-badge";

export function NearbyShowrooms({ variantId }: { variantId: string }) {
  const showrooms = rankShowrooms(variantId).slice(0, 3);

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="flex items-center gap-2 font-bold">
          <Store className="size-4 text-muted-foreground" aria-hidden />
          Cheapest showrooms nearby
        </h2>
        <Link
          href={routes.compare}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          All
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      <ul className="mt-3 divide-y">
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
    </Card>
  );
}
