import { ArrowDownRight, CarFront, Minus, ShieldCheck } from "lucide-react";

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
    <Card className="print:border-0 print:shadow-none">
      <CardContent className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-3 border-b pb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-primary">
              {siteConfig.name} · {siteConfig.region}
            </p>
            <h2 className="mt-2 text-xl font-bold">{fair.variant.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {fair.pincode} · {ownerLabel[fair.ownerType]} · {paymentLabel[fair.payment]}
            </p>
          </div>
          <span className="flex size-11 items-center justify-center rounded-xl bg-accent text-primary">
            <CarFront className="size-5" aria-hidden />
          </span>
        </div>

        <div className="grid gap-6 border-b py-6 sm:grid-cols-3">
          <Stat
            label="Fair on-road range"
            value={formatLakhRange(fair.fairLow, fair.fairHigh)}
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
            <h3 className="text-xs font-semibold uppercase tracking-wide text-danger">
              Ask to remove or review
            </h3>
            {summary.flaggedLines.length > 0 ? (
              <ul className="mt-3 space-y-2.5">
                {summary.flaggedLines.map((line) => {
                  const Icon = line.bucket === "optional" ? Minus : ArrowDownRight;
                  return (
                    <li key={line.id} className="flex items-start gap-2 text-sm">
                      <Icon className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                      <span>
                        {line.label}{" "}
                        <span className="whitespace-nowrap font-semibold tabular-nums">
                          +{formatRupees(overchargeFor(line))}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Nothing above the fair amount.</p>
            )}
          </section>
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-primary">
              What to say
            </h3>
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
