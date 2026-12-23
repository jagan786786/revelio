"use client";

import { useQuery } from "@tanstack/react-query";
import { Landmark } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { componentLabel, describeCharge, describeConditions } from "@/lib/describe-tax-rule";
import { formatDay } from "@/lib/dates";
import { isLiveApi, OWNER_TYPES, rulesInForceQuery } from "@/services/fairquote";
import { ownerTypeLabel } from "@/lib/owner-type";
import { demoRoadTaxRows, roadTaxTable } from "../lib/road-tax-table";

/** We price Telangana today; a second state adds a choice here. */
const STATE = "TG";

/** The very rules today's prices use, read from the API, so this page can't fall behind them. */
export function RatesInForce() {
  const live = isLiveApi();
  const { data, isPending, isError } = useQuery({ ...rulesInForceQuery(STATE), enabled: live });
  const table = roadTaxTable(data?.rules ?? []);
  const rows = live ? table.rows : demoRoadTaxRows();
  const { others } = table; // waivers, fixed amounts and fees: said in words below
  return (
    <SectionCard
      icon={Landmark}
      title="Telangana rates used today"
      description="Road tax is a share of the whole ex-showroom price, paid once."
      bodyClassName="p-0 sm:p-0"
    >
      {live && isPending && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
      {isError && <p className="p-6 text-sm text-destructive">The rates didn’t load.</p>}
      {rows.length > 0 && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="px-5 py-2.5 font-medium sm:px-6">Ex-showroom price</th>
              {OWNER_TYPES.map((buyer) => (
                <th
                  key={buyer}
                  className="px-3 py-2.5 text-right font-medium last:pr-5 sm:last:pr-6"
                >
                  {ownerTypeLabel[buyer]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y tabular-nums">
            {rows.map((row) => (
              <tr key={row.price}>
                <th scope="row" className="px-5 py-2.5 text-left font-medium sm:px-6">
                  {row.price}
                </th>
                {OWNER_TYPES.map((buyer) => (
                  <td key={buyer} className="px-3 py-2.5 text-right last:pr-5 sm:last:pr-6">
                    {row.rates[buyer]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {others.length > 0 && (
        <ul className="divide-y border-t text-sm">
          {others.map((rule) => (
            <li key={rule.id} className="px-5 py-2.5 sm:px-6">
              <span className="font-medium">
                {componentLabel(rule.component)}: {describeCharge(rule.charge)}
              </span>{" "}
              <span className="text-muted-foreground">
                · {describeConditions(rule)}
                {rule.isException && " · instead of the usual rate"}
                {rule.validUntil && ` · before ${formatDay(rule.validUntil)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
