import type { UseQueryResult } from "@tanstack/react-query";
import { Target } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { formatDay } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import type { DealerAccuracy } from "@/services/fairquote";
import { CardState } from "./card-state";

/** How far the invoice was from the quote the buyer accepted, dealer by dealer. */
export function AccuracyCard({
  query,
  cityName,
}: {
  query: UseQueryResult<DealerAccuracy>;
  cityName: string;
}) {
  return (
    <SectionCard
      id="accuracy"
      icon={Target}
      title={`Quote and invoice in ${cityName}`}
      description="The middle difference between the quote a buyer accepted and the invoice they got, up or down, for the same package."
    >
      <CardState query={query}>
        {({ dealers, minMatched, since }) =>
          dealers.length === 0 ? (
            <p role="status" className="rounded-lg bg-muted/60 p-4 text-sm">
              <strong>Not enough data yet.</strong> A dealer shows here once at least {minMatched}{" "}
              checked purchases match the quote the buyer accepted.
            </p>
          ) : (
            <>
              <ul className="divide-y">
                {dealers.map((dealer) => (
                  <li key={dealer.dealerName} className="space-y-0.5 py-3 text-sm first:pt-0">
                    <p className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold">{dealer.dealerName}</span>
                      <span className="font-bold tabular-nums">
                        {formatRupees(dealer.medianDifference)}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {dealer.matched} purchases{leftOut(dealer.excluded)}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">
                Purchases since {formatDay(since)}, all cars. The smallest difference first.
              </p>
            </>
          )
        }
      </CardState>
    </SectionCard>
  );
}

function leftOut({
  changedPackage,
  laterQuote,
  unconfirmedQuote,
}: DealerAccuracy["dealers"][number]["excluded"]) {
  const reasons = [
    changedPackage > 0 && `${String(changedPackage)} because the package changed`,
    laterQuote > 0 && `${String(laterQuote)} because the quote is dated after the purchase`,
    unconfirmedQuote > 0 &&
      `${String(unconfirmedQuote)} because we couldn’t confirm whose quote it was`,
  ].filter(Boolean);
  return reasons.length > 0 ? `. Left out: ${reasons.join(", ")}` : "";
}
