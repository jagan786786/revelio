"use client";

import { useQuery } from "@tanstack/react-query";
import { Landmark } from "lucide-react";
import { useState } from "react";

import { SectionCard } from "@/components/shared/section-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePlace } from "@/features/place";
import { componentLabel, describeCharge, describeConditions } from "@/lib/describe-tax-rule";
import { formatDay } from "@/lib/dates";
import { OWNER_TYPES, rulesInForceQuery, statesQuery } from "@/services/fairquote";
import { ownerTypeLabel } from "@/lib/owner-type";
import { roadTaxTable } from "../lib/road-tax-table";

/** The very rules today's prices use, read from the API, so this page can't fall behind them. */
export function RatesInForce() {
  const { place } = usePlace();
  const { data: states } = useQuery(statesQuery());
  const [picked, setPicked] = useState<string | null>(null);
  const stateCode = picked ?? place?.stateCode ?? states?.[0]?.code ?? "";
  const state = states?.find(({ code }) => code === stateCode)?.name;
  const { data, isPending, isError } = useQuery({
    ...rulesInForceQuery(stateCode),
    enabled: stateCode !== "",
  });
  const table = roadTaxTable(data?.rules ?? []);
  const { rows, others } = table; // others: waivers, fixed amounts and fees, said in words below
  return (
    <SectionCard
      icon={Landmark}
      title={state ? `${state} rates used today` : "Rates used today"}
      description="Road tax is a share of the whole ex-showroom price, paid once."
      bodyClassName="p-0 sm:p-0"
      aside={
        states && (
          <Select value={stateCode} onValueChange={setPicked}>
            <SelectTrigger aria-label="State" className="h-9 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {states.map(({ code, name }) => (
                <SelectItem key={code} value={code}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )
      }
    >
      {data && rows.length === 0 && (
        <p className="p-6 text-sm text-muted-foreground">
          We have no checked road tax for this state yet, so we show no prices there.
        </p>
      )}
      {isPending && <p className="p-6 text-sm text-muted-foreground">Loading…</p>}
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
