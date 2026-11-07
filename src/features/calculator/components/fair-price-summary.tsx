import { IndianRupee, ShieldCheck } from "lucide-react";

import { formatLakhRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FairPrice } from "@/services/fairquote";
import { siteConfig } from "@/config/site";

export function FairPriceSummary({ price, updating }: { price: FairPrice; updating: boolean }) {
  return (
    <section
      aria-live="polite"
      className={cn(
        "rounded-2xl bg-primary p-6 text-primary-foreground transition-opacity sm:p-8",
        updating && "opacity-70",
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary-foreground/70">
            Fair on-road price
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight sm:text-4xl">
            {formatLakhRange(price.fairLow, price.fairHigh)}
          </p>
          <p className="mt-2 text-sm text-primary-foreground/80">
            {price.variant.name} · {siteConfig.region}, {siteConfig.state}
          </p>
        </div>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/10">
          <IndianRupee className="size-5" aria-hidden />
        </span>
      </div>
      <p className="mt-4 flex items-center gap-1.5 text-[11px] text-primary-foreground/70">
        <ShieldCheck className="size-3.5" aria-hidden />
        {price.sourceNote}
      </p>
    </section>
  );
}
