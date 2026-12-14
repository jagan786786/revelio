"use client";

import {
  ClipboardCheck,
  FileCheck2,
  IndianRupee,
  ListX,
  MessageCircle,
  PiggyBank,
  Printer,
  Send,
  Store,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { formatLakhRange, formatLakhs, formatRupees } from "@/lib/format";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { getSampleQuote } from "@/services/fairquote";
import { buildNegotiationPack } from "./lib/build-pack";
import { PackDocument } from "./components/pack-document";

export function NegotiationPackPage() {
  const { quoteCheck } = useQuoteCheck();
  const usingSample = !quoteCheck;
  const pack = useMemo(() => buildNegotiationPack(quoteCheck ?? getSampleQuote()), [quoteCheck]);
  const { copy } = useCopyToClipboard();
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(pack.shareText)}`;

  return (
    <>
      <PageHeader
        title="Negotiation pack"
        description="Your target price and what to say, built from your quote. Check it on your phone or print it before you go."
        className="print:hidden"
        actions={
          <Button variant="outline" onClick={() => window.print()}>
            <Printer />
            Print or save PDF
          </Button>
        }
      />
      <StatGrid className="mb-6 print:hidden">
        <StatTile
          icon={IndianRupee}
          label="Your target"
          value={formatLakhRange(pack.fair.fairLow, pack.fair.fairHigh)}
          hint="Fair on-road price"
        />
        <StatTile
          icon={PiggyBank}
          tone={pack.summary.overcharge > 0 ? "success" : "neutral"}
          label="You could save"
          value={formatRupees(pack.summary.overcharge)}
          hint="By questioning the lines below"
        />
        <StatTile
          icon={ListX}
          tone="danger"
          label="Lines to question"
          value={String(pack.summary.flaggedLines.length)}
          hint="Each with a line to say"
        />
        <StatTile
          icon={Store}
          tone="neutral"
          label="Best nearby"
          value={pack.bestShowroom ? formatLakhs(pack.bestShowroom.effectivePrice) : "—"}
          hint={pack.bestShowroom?.name}
        />
      </StatGrid>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_300px] [&>*]:min-w-0">
        <div className="space-y-4">
          {usingSample && (
            <InfoNote icon={FileCheck2} className="rounded-lg border bg-card p-3 print:hidden">
              This pack uses a sample quote.{" "}
              <Link
                href={routes.quoteChecker}
                className="font-semibold text-primary hover:underline"
              >
                Audit your own quote
              </Link>{" "}
              to build one for your car.
            </InfoNote>
          )}
          <PackDocument pack={pack} />
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 print:hidden">
          <SectionCard
            id="share-pack"
            icon={Send}
            title="Take it with you"
            description="Send it to yourself or someone coming along."
          >
            <div className="grid gap-2">
              <Button asChild>
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle />
                  Share on WhatsApp
                </a>
              </Button>
              <Button
                variant="outline"
                onClick={() => copy(pack.script.join("\n"), "Script copied")}
              >
                <ClipboardCheck />
                Copy the script
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer />
                Print or save PDF
              </Button>
            </div>
          </SectionCard>
        </aside>
      </div>
    </>
  );
}
