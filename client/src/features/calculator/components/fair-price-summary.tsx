import { PieChart } from "lucide-react";

import { FairMark } from "@/components/shared/pen-marks";
import { PriceSplitBar } from "@/components/shared/price-split-bar";
import { SectionCard } from "@/components/shared/section-card";
import { SourceNote } from "@/components/shared/source-note";
import { siteConfig } from "@/config/site";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { splitFairPrice } from "@/lib/price-split";
import { cn } from "@/lib/utils";
import type { FairPrice } from "@/services/fairquote";

/** The answer: the fair range, and a bar showing what that money pays for. */
export function FairPriceSummary({ price, updating }: { price: FairPrice; updating: boolean }) {
  return (
    <div
      aria-live="polite"
      aria-busy={updating}
      className={cn("transition-opacity", updating && "opacity-60")}
    >
      <SectionCard
        id="fair-summary"
        icon={PieChart}
        title="Where your money goes"
        description={`${price.variant.name} · ${siteConfig.region}`}
      >
        <div className="@container flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <p className="text-sm text-muted-foreground">Fair on-road price</p>
            <p className="font-display mt-1 whitespace-nowrap text-[min(2.5rem,9cqi)] leading-none">
              <FairMark>{formatLakhRange(price.fairLow, price.fairHigh)}</FairMark>
            </p>
          </div>
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{formatRupees(price.fixedTotal)}</span>{" "}
            must pay + insurance
          </p>
        </div>
        <PriceSplitBar parts={splitFairPrice(price)} className="mt-5" />
        <SourceNote className="mt-4">{price.sourceNote}</SourceNote>
      </SectionCard>
    </div>
  );
}
