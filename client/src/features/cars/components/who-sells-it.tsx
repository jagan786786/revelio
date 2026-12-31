import { MessagesSquare, Phone, Store } from "lucide-react";
import Link from "next/link";

import { ConfidenceBadge } from "@/components/shared/confidence-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { KmStone } from "@/components/shared/km-stone";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { fairVerdict, verdictColour } from "@/lib/fair-verdict";
import { formatRupees } from "@/lib/format";
import { purchaseHref } from "@/lib/purchase-link";
import { cn } from "@/lib/utils";
import type { CarOnSale, Showroom } from "@/services/fairquote";
import type { CarPageState } from "../hooks/use-car-page";
import { PriceRoad } from "./price-road";

/** Showrooms with a quote for this car, the lowest price first, each next to the fair price. */
export function WhoSellsIt({ state }: { state: CarPageState }) {
  const { car, showrooms, sellers, purchase, near } = state;
  if (!car) return null;
  const { variant } = car;
  return (
    <section id="showrooms" aria-labelledby="who" className="mt-10 scroll-mt-20">
      <h2 id="who" className="font-display text-2xl sm:text-[1.75rem]">
        Showrooms selling the {variant.model} {variant.variant}
      </h2>
      {sellers === "loading" && (
        <p role="status" className="mt-4 text-muted-foreground">
          Checking showrooms…
        </p>
      )}
      {sellers === "failed" && (
        <p role="alert" className="mt-4">
          Showrooms didn’t load.{" "}
          <Button variant="link" className="px-1" onClick={state.retrySellers}>
            Try again
          </Button>
        </p>
      )}
      {sellers === "ready" && showrooms.length === 0 && (
        <div className="mt-5">
          <EmptyState
            icon={Store}
            title="No checked quote near you yet"
            description="Take the fair price above with you when you ask for a quote."
            action={
              near &&
              near.count > 0 && (
                <Button asChild variant="outline">
                  <Link
                    href={state.link(
                      `${routes.showrooms}?brand=${encodeURIComponent(variant.brand)}`,
                    )}
                  >
                    {near.count} {variant.brand} {near.count === 1 ? "showroom" : "showrooms"} near
                    you
                  </Link>
                </Button>
              )
            }
          />
        </div>
      )}
      {showrooms.length > 0 && (
        <>
          <p className="mt-1.5 text-muted-foreground">
            The same car on the road. Lowest price first.
          </p>
          <PriceRoad showrooms={showrooms} car={car} />
          <ol className="mt-5 space-y-3">
            {showrooms.map((showroom) => (
              <Seller key={showroom.id} showroom={showroom} car={car} link={state.link} />
            ))}
          </ol>
        </>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-x-8 gap-y-4 rounded-xl bg-accent p-5 sm:px-6">
        <p className="min-w-0 flex-[1_1_24rem]">
          <strong>Want a better price?</strong> Ask several showrooms at once. Each one answers you
          privately and never sees what the others offered.
        </p>
        <Button asChild className="h-12 px-6 text-base font-bold">
          <Link href={purchaseHref(routes.quoteRequests, purchase)}>
            <MessagesSquare aria-hidden /> Ask for private offers
          </Link>
        </Button>
      </div>
    </section>
  );
}

function Seller({
  showroom,
  car,
  link,
}: {
  showroom: Showroom;
  car: CarOnSale;
  link: CarPageState["link"];
}) {
  const verdict = fairVerdict({ ...showroom, fairLow: car.fairLow, fairHigh: car.fairHigh });
  const lowest = showroom.badges.includes("lowest_price");
  const href = link(`${routes.showrooms}/${encodeURIComponent(showroom.id)}`);
  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-x-6 gap-y-4 rounded-xl border bg-card p-5 transition-colors duration-200 hover:border-ink/40 sm:px-6",
        lowest && "border-success bg-success-soft/50",
      )}
    >
      <KmStone km={showroom.distanceKm} />
      <div className="min-w-0 flex-[2_1_13rem]">
        <h3 className="text-lg font-bold">
          <Link href={href} className="hover:text-primary hover:underline">
            {showroom.name}
          </Link>
        </h3>
        <p className="text-sm text-muted-foreground">{showroom.area}</p>
        <div className="mt-2">
          <ConfidenceBadge showroom={showroom} />
        </div>
      </div>
      <div className="flex-[1_1_11rem]">
        <p className="font-display text-2xl tabular-nums">{formatRupees(showroom.price)}</p>
        <p className={cn("text-sm font-semibold", verdictColour[verdict.tone])}>{verdict.text}</p>
      </div>
      <ul className="flex-[1_1_11rem] text-sm text-muted-foreground">
        {showroom.highlights
          .filter(({ tone }) => tone !== "negative")
          .slice(0, 2)
          .map(({ label }) => (
            <li key={label}>{label}</li>
          ))}
      </ul>
      <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
        {showroom.contact && (
          <Button asChild variant="outline" className="h-11 px-5 font-bold">
            <a href={`tel:${showroom.contact.phone}`}>
              <Phone aria-hidden />
              <span>
                Call<span className="sr-only"> {showroom.name}</span>
              </span>
            </a>
          </Button>
        )}
        <Button
          asChild
          variant="outline"
          className="h-11 border-2 border-primary px-5 font-bold text-primary"
        >
          <Link href={href}>
            <span>
              View offer<span className="sr-only"> of {showroom.name}</span>
            </span>
          </Link>
        </Button>
      </div>
    </li>
  );
}
