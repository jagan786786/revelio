"use client";

import { ChevronDown } from "lucide-react";
import { Fragment, useState } from "react";

import { ChargeBucketBadge } from "@/components/shared/charge-bucket-badge";
import { ChargeExplanation } from "@/components/shared/charge-explanation";
import { FairMark, Struck } from "@/components/shared/pen-marks";
import { formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import { chargeBuckets, groupByBucket, overchargeFor, type PriceLine } from "@/services/fairquote";

/** Dealer vs fair, line by line, grouped by bucket. Rows expand to explain the charge. */
export function ComparisonTable({ lines }: { lines: PriceLine[] }) {
  const [openLine, setOpenLine] = useState<string | null>(null);
  const groups = groupByBucket(
    lines.filter((line) => line.dealerAmount > 0 || line.fairAmount > 0),
  );

  return (
    <table className="w-full text-sm">
      <caption className="sr-only">Dealer quote compared with fair price, by charge</caption>
      <thead>
        <tr className="border-b text-sm text-muted-foreground">
          <th scope="col" className="py-2 pr-3 text-left font-semibold">
            Charge
          </th>
          <th scope="col" className="hidden py-2 px-3 text-right font-semibold sm:table-cell">
            Dealer
          </th>
          <th scope="col" className="hidden py-2 px-3 text-right font-semibold sm:table-cell">
            Fair
          </th>
          <th scope="col" className="py-2 pl-3 text-right font-semibold">
            <span className="sm:hidden">Dealer / fair</span>
            <span className="hidden sm:inline">Difference</span>
          </th>
          <th scope="col" className="w-8">
            <span className="sr-only">Details</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {groups.map(({ bucket, lines: groupLines }) => (
          <Fragment key={bucket}>
            <tr>
              <th
                scope="colgroup"
                colSpan={5}
                className="bg-muted/50 px-3 py-2 text-left text-xs font-semibold text-muted-foreground"
              >
                {chargeBuckets.find((item) => item.id === bucket)?.title}
              </th>
            </tr>
            {groupLines.map((line) => {
              const open = openLine === line.id;
              const over = overchargeFor(line);
              return (
                <Fragment key={line.id}>
                  <tr className={cn("border-b align-top", open && "border-b-0")}>
                    <td className="py-3 pr-3">
                      <span className="flex flex-wrap items-center gap-2 font-medium">
                        {line.label}
                        <ChargeBucketBadge bucket={line.bucket} />
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {line.source}
                      </span>
                    </td>
                    <td className="hidden px-3 py-3 text-right tabular-nums sm:table-cell">
                      {over > 0 ? (
                        <Struck>{formatRupees(line.dealerAmount)}</Struck>
                      ) : (
                        formatRupees(line.dealerAmount)
                      )}
                    </td>
                    <td className="hidden px-3 py-3 text-right font-semibold tabular-nums sm:table-cell">
                      {over > 0 ? (
                        <FairMark>{formatRupees(line.fairAmount)}</FairMark>
                      ) : (
                        formatRupees(line.fairAmount)
                      )}
                    </td>
                    <td className="py-3 pl-3 text-right tabular-nums">
                      <span className="block sm:hidden">
                        {over > 0 ? (
                          <Struck>{formatRupees(line.dealerAmount)}</Struck>
                        ) : (
                          formatRupees(line.dealerAmount)
                        )}
                        {over > 0 && (
                          <span className="mt-1 block text-xs">
                            fair <FairMark>{formatRupees(line.fairAmount)}</FairMark>
                          </span>
                        )}
                      </span>
                      {over > 0 ? (
                        <span className="mt-1 block font-hand text-base font-bold text-danger sm:mt-0">
                          +{formatRupees(over)}
                        </span>
                      ) : (
                        <span className="hidden text-success sm:inline">Fair</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-1">
                      <button
                        type="button"
                        onClick={() => setOpenLine(open ? null : line.id)}
                        aria-expanded={open}
                        aria-label={`${open ? "Hide" : "Explain"} ${line.label}`}
                        className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
                      >
                        <ChevronDown
                          className={cn("size-4 transition-transform", open && "rotate-180")}
                        />
                      </button>
                    </td>
                  </tr>
                  {open && (
                    <tr className="border-b">
                      <td colSpan={5} className="pb-3">
                        <ChargeExplanation line={line} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </Fragment>
        ))}
      </tbody>
    </table>
  );
}
