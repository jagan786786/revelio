import { FairMark } from "@/components/shared/pen-marks";
import { SourceNote } from "@/components/shared/source-note";
import { siteConfig } from "@/config/site";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FairPrice } from "@/services/fairquote";

export function FairPriceSummary({ price, updating }: { price: FairPrice; updating: boolean }) {
  return (
    <section
      aria-live="polite"
      aria-busy={updating}
      className={cn("paper px-6 py-7 transition-opacity sm:px-8", updating && "opacity-60")}
    >
      <p className="text-sm font-medium text-muted-foreground">
        Fair on-road price for the {price.variant.name} in {siteConfig.region}
      </p>
      <p className="font-display mt-3 text-4xl leading-none sm:text-5xl">
        <FairMark>{formatLakhRange(price.fairLow, price.fairHigh)}</FairMark>
      </p>
      <p className="mt-4 text-sm leading-6 text-muted-foreground">
        {formatRupees(price.fixedTotal)} you must pay, plus insurance between{" "}
        {formatRupees(price.insuranceLow)} and {formatRupees(price.insuranceHigh)}.
      </p>
      <SourceNote className="mt-3">{price.sourceNote}</SourceNote>
    </section>
  );
}
