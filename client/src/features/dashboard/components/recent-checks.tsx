import { History } from "lucide-react";

import { Card } from "@/components/ui/card";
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
    <Card className="p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-bold">
        <History className="size-4 text-muted-foreground" aria-hidden />
        Recent price checks
      </h2>
      {history.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Checks you run in Fair price show up here, so you can compare cars side by side.
        </p>
      ) : (
        <div className="-mx-5 mt-3 overflow-x-auto sm:-mx-6">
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
    </Card>
  );
}
