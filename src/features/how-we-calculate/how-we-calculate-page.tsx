import {
  BadgeCheck,
  BookOpen,
  FileCheck2,
  Gauge,
  IndianRupee,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { SourceNote } from "@/components/shared/source-note";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { chargeBuckets, TELANGANA_RATES, type ChargeBucket } from "@/services/fairquote";

const bucketStyle: Record<ChargeBucket, { icon: LucideIcon; tone: string }> = {
  fixed: { icon: ShieldCheck, tone: "bg-success/10 text-success" },
  range: { icon: Gauge, tone: "bg-warning/20 text-warning-foreground" },
  optional: { icon: X, tone: "bg-danger/10 text-danger" },
};

const labels: {
  badge: string;
  variant: BadgeProps["variant"];
  icon?: LucideIcon;
  meaning: string;
}[] = [
  {
    badge: "Verified",
    variant: "success",
    icon: BadgeCheck,
    meaning: "A shared proforma with a visible date. Not a guarantee of today’s final price.",
  },
  {
    badge: "Estimated",
    variant: "muted",
    icon: Gauge,
    meaning:
      "A local estimate from dealer patterns. Always labelled, never shown as a confirmed quote.",
  },
  {
    badge: "Calculated",
    variant: "info",
    meaning: "Computed from the chosen car, your payment mode, and Telangana rules.",
  },
];

const percent = (rate: number) => `${(rate * 100).toFixed(rate < 0.01 ? 2 : 0)}%`;

const sources = [
  { title: "Ex-showroom", detail: "Manufacturer price list." },
  {
    title: "Road tax & registration",
    detail: `Telangana Transport Department — about ${percent(TELANGANA_RATES.roadTax)} road tax and ${percent(TELANGANA_RATES.registration)} registration in this demo.`,
  },
  {
    title: "TCS",
    detail: `Income Tax Department — ${percent(TELANGANA_RATES.tcs)} on cars above ₹10 lakh, claimable in your return.`,
  },
  {
    title: "Insurance",
    detail: "Indicative Hyderabad market range; exact cover varies by insurer and add-ons.",
  },
  {
    title: "Handling & add-ons",
    detail: "Not statutory. Ask for an itemised invoice and remove what you didn’t choose.",
  },
];

export function HowWeCalculatePage() {
  return (
    <>
      <PageHeader
        eyebrow="How we calculate"
        title="Three buckets. No mystery charges."
        description="We separate published rules from market prices and dealer extras so you can decide with a clear picture."
        actions={
          <Button asChild variant="outline">
            <Link href={routes.calculator}>
              <IndianRupee />
              Try the calculator
            </Link>
          </Button>
        }
      />
      <div className="mx-auto max-w-5xl space-y-12">
        <section className="grid gap-4 md:grid-cols-3">
          {chargeBuckets.map((bucket) => {
            const { icon: Icon, tone } = bucketStyle[bucket.id];
            return (
              <article key={bucket.id} className="rounded-xl border bg-card p-6">
                <span className={cn("flex size-10 items-center justify-center rounded-lg", tone)}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <h2 className="mt-4 font-bold">{bucket.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{bucket.description}</p>
                <SourceNote>{bucket.source}</SourceNote>
              </article>
            );
          })}
        </section>

        <section className="grid gap-8 md:grid-cols-[1fr_0.9fr]">
          <div>
            <h2 className="text-lg font-bold">What the labels mean</h2>
            <dl className="mt-4 space-y-4">
              {labels.map(({ badge, variant, icon: Icon, meaning }) => (
                <div key={badge} className="grid grid-cols-[110px_1fr] items-start gap-3">
                  <dt>
                    <Badge variant={variant}>
                      {Icon && <Icon aria-hidden />}
                      {badge}
                    </Badge>
                  </dt>
                  <dd className="text-sm leading-6 text-muted-foreground">{meaning}</dd>
                </div>
              ))}
            </dl>
          </div>
          <aside className="rounded-xl border bg-card p-6">
            <h2 className="flex items-center gap-2 font-bold">
              <BookOpen className="size-4 text-primary" aria-hidden />
              Source guide
            </h2>
            <ul className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">
              {sources.map((source) => (
                <li key={source.title}>
                  <span className="font-semibold text-foreground">{source.title}:</span>{" "}
                  {source.detail}
                </li>
              ))}
            </ul>
          </aside>
        </section>

        <section className="flex flex-col items-start justify-between gap-4 rounded-xl border bg-card p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold">Your quote, explained line by line.</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Check a proforma before you visit the showroom.
            </p>
          </div>
          <Button asChild>
            <Link href={routes.quoteChecker}>
              <FileCheck2 />
              Check a quote
            </Link>
          </Button>
        </section>
      </div>
    </>
  );
}
