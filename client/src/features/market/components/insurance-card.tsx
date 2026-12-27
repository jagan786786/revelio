import type { UseQueryResult } from "@tanstack/react-query";
import { FileQuestion, ShieldCheck } from "lucide-react";

import { InfoNote } from "@/components/shared/info-note";
import { SectionCard } from "@/components/shared/section-card";
import { formatDay } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { describeInsurance } from "@/lib/insurance-labels";
import type { InsuranceComparison } from "@/services/fairquote";
import { CardState, NotEnough } from "./card-state";

/** Premiums, only ever next to others for exactly the same cover. */
export function InsuranceCard({ query }: { query: UseQueryResult<InsuranceComparison> }) {
  return (
    <SectionCard
      id="insurance"
      icon={ShieldCheck}
      title="Insurance quoted"
      description="From the lowest to the highest premium, for the same cover, years and add-ons."
    >
      <CardState query={query}>
        {({ groups, minDealers, missingDetails, since }) => (
          <div className="space-y-4">
            {groups.length === 0 ? (
              <NotEnough minDealers={minDealers} />
            ) : (
              <ul className="divide-y">
                {groups.map((group) => {
                  const cover = describeInsurance(group);
                  return (
                    <li key={cover} className="space-y-0.5 py-3 text-sm first:pt-0 last:pb-0">
                      <p>{cover}</p>
                      <p className="font-bold tabular-nums">
                        {formatRupees(group.low)} to {formatRupees(group.high)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {group.observations} quotes from {group.dealers} showrooms since{" "}
                        {formatDay(since)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
            {missingDetails && (
              <InfoNote icon={FileQuestion}>
                Some quotes don’t say what their insurance covers, so they can’t be compared and are
                left out.
              </InfoNote>
            )}
          </div>
        )}
      </CardState>
    </SectionCard>
  );
}
