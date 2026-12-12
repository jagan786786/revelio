import { Check } from "lucide-react";
import type { ReactNode } from "react";

import { formatRupees } from "@/lib/format";
import { calculateFairPrice, getSampleQuote, type PriceLine } from "@/services/fairquote";

type Kind = { title: string; detail: string; sample: ReactNode; caption: string };

/** The three kinds of charge in an on-road price, each shown with its pen treatment. */
export function ChargeKinds() {
  const fair = calculateFairPrice();
  const amountOf = (lines: PriceLine[], id: string, key: "fairAmount" | "dealerAmount") =>
    lines.find((line) => line.id === id)?.[key] ?? 0;
  const roadTax = amountOf(fair.lines, "road-tax", "fairAmount");
  const handling = amountOf(getSampleQuote().lines, "handling", "dealerAmount");

  const kinds: Kind[] = [
    {
      title: "Must pay",
      detail:
        "Ex-showroom, road tax, registration and TCS are set by the maker and Telangana. Every showroom charges the same.",
      sample: (
        <span className="inline-flex items-center gap-2">
          {formatRupees(roadTax)}
          <Check className="size-6 text-success" aria-hidden />
        </span>
      ),
      caption: "Road tax, ticked",
    },
    {
      title: "Shop around",
      detail:
        "Insurance is a market price. The same zero-dep cover is often far cheaper outside the showroom.",
      sample: (
        <span className="mark-fair">
          {formatRupees(fair.insuranceLow)} – {formatRupees(fair.insuranceHigh)}
        </span>
      ),
      caption: "Fair insurance range, highlighted",
    },
    {
      title: "You can refuse",
      detail:
        "Handling fees, accessory bundles and extended warranties are dealer extras. You can ask to remove them.",
      sample: (
        <span className="relative inline-block text-muted-foreground">
          {formatRupees(handling)}
          <span
            aria-hidden
            className="absolute -inset-x-2 top-[52%] h-[3px] -rotate-[5deg] rounded-full bg-danger"
          />
        </span>
      ),
      caption: "Handling fee, struck out",
    },
  ];

  return (
    <section aria-labelledby="charge-kinds" className="render-lazy border-t border-ink/15 py-16">
      <h2 id="charge-kinds" className="font-display max-w-xl text-3xl leading-tight sm:text-4xl">
        Every on-road price hides three kinds of charge.
      </h2>
      <div className="mt-10 grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-border">
        {kinds.map((kind) => (
          <article key={kind.title} className="md:px-8 md:first:pl-0 md:last:pr-0">
            <p
              className="text-3xl font-semibold tabular-nums tracking-tight"
              aria-label={kind.caption}
            >
              {kind.sample}
            </p>
            <h3 className="mt-6 text-lg font-bold">{kind.title}</h3>
            <p className="mt-2 text-pretty leading-7 text-muted-foreground">{kind.detail}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
