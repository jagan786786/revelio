import { History } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { formatLakhRange } from "@/lib/format";
import type { PriceCheckRecord } from "@/providers/workspace-store";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export function RecentChecks({ history }: { history: PriceCheckRecord[] }) {
  return (
    <SectionCard
      id="recent-checks"
      icon={History}
      tone="neutral"
      title="Recent price checks"
      description="Cars you’ve priced, newest first."
      bodyClassName={history.length === 0 ? undefined : "p-0 sm:p-0"}
    >
      {history.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Checks you run in Fair price show up here, so you can compare cars side by side.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th scope="col" className="px-5 py-2 font-medium sm:px-6">
                  Car
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  Pincode
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  Fair on-road
                </th>
                <th scope="col" className="px-5 py-2 text-right font-medium sm:px-6">
                  Checked
                </th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr key={item.id} className="border-b last:border-0">
                  <td className="px-5 py-3 font-medium sm:px-6">{item.variantName}</td>
                  <td className="px-2 py-3 tabular-nums text-muted-foreground">{item.pincode}</td>
                  <td className="whitespace-nowrap px-2 py-3 text-right font-semibold tabular-nums">
                    {formatLakhRange(item.fairLow, item.fairHigh)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right text-muted-foreground sm:px-6">
                    {dateFormatter.format(new Date(item.checkedAt))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
