import { ShieldCheck } from "lucide-react";

import { FairMark, Struck } from "@/components/shared/pen-marks";
import { SourceNote } from "@/components/shared/source-note";
import { Stat } from "@/components/shared/stat";
import { Card, CardContent } from "@/components/ui/card";
import { siteConfig } from "@/config/site";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { overchargeFor } from "@/services/fairquote";
import type { NegotiationPack } from "../build-pack";

const ownerLabel = { individual: "Individual", company: "Company" } as const;
const paymentLabel = { cash: "Cash", loan: "Loan" } as const;

export function PackDocument({ pack }: { pack: NegotiationPack }) {
  const { fair, summary, bestShowroom, script } = pack;

  return (
    <Card className="paper border-0 print:shadow-none">
      <CardContent className="p-6 sm:p-8">
        <div className="border-b-2 border-ink pb-6">
          <p className="text-sm font-medium text-muted-foreground">
            {siteConfig.name} negotiation notes, {siteConfig.region}
          </p>
          <h2 className="font-display mt-2 text-2xl leading-tight">{fair.variant.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pincode {fair.pincode}, {ownerLabel[fair.ownerType].toLowerCase()} buyer,{" "}
            {paymentLabel[fair.payment].toLowerCase()} purchase
          </p>
        </div>

        <div className="grid gap-6 border-b py-6 sm:grid-cols-3">
          <Stat
            label="Fair on-road range"
            value={<FairMark>{formatLakhRange(fair.fairLow, fair.fairHigh)}</FairMark>}
            note={<SourceNote>{fair.sourceNote}</SourceNote>}
          />
          <Stat
            label="Best nearby showroom"
            value={bestShowroom ? formatRupees(bestShowroom.effectivePrice) : "—"}
            note={bestShowroom && <SourceNote>{bestShowroom.name}</SourceNote>}
          />
          <Stat
            label="Insurance market estimate"
            value={`from ${formatRupees(fair.insuranceLow)}`}
            note={<SourceNote>Compare equivalent cover</SourceNote>}
          />
        </div>

        <div className="grid gap-8 py-6 sm:grid-cols-[0.8fr_1.2fr]">
          <section>
            <h3 className="text-base font-bold text-danger">Ask to remove or review</h3>
            {summary.flaggedLines.length > 0 ? (
              <ul className="mt-3 divide-y divide-dashed">
                {summary.flaggedLines.map((line) => (
                  <li key={line.id} className="py-2.5 text-sm">
                    <span className="font-medium">{line.label}</span>
                    <span className="mt-1 flex items-baseline justify-between gap-3 tabular-nums">
                      <Struck>{formatRupees(line.dealerAmount)}</Struck>
                      <span className="font-hand text-base font-bold text-danger">
                        save {formatRupees(overchargeFor(line))}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Nothing above the fair amount.</p>
            )}
          </section>
          <section>
            <h3 className="text-base font-bold">What to say</h3>
            <ol className="mt-3 space-y-3">
              {script.map((line, index) => (
                <li key={line} className="flex gap-3 text-sm leading-6">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold">
                    {index + 1}
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <p className="flex items-center gap-2 border-t pt-4 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-success" aria-hidden />
          Demo estimates · confirm the current dealer proforma before booking.
        </p>
      </CardContent>
    </Card>
  );
}
