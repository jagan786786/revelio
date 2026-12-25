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
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { InfoNote } from "@/components/shared/info-note";
import { SectionCard } from "@/components/shared/section-card";
import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatLakhRange, formatLakhs, formatRupees } from "@/lib/format";
import { PackDocument } from "./pack-document";
import { useNegotiationPack } from "../hooks/use-negotiation-pack";

export function NegotiationPackScreen() {
  const { opening, problem, usingSample, pack, nearby, sourceNote, copy, whatsappUrl } =
    useNegotiationPack();
  if (opening) return <CardSkeleton label="Opening your saved quote…" />;
  if (problem) {
    return (
      <EmptyState
        icon={FileCheck2}
        title="We can’t open this quote"
        description={problem}
        action={
          <Button asChild>
            <Link href={routes.savedQuotes}>Your saved quotes</Link>
          </Button>
        }
      />
    );
  }
  if (!pack) {
    return (
      <EmptyState
        icon={FileCheck2}
        title="Audit your quote first"
        description="Your pack is made from your own dealer’s quote: what is fair, what to question and what to say."
        action={
          <Button asChild>
            <Link href={routes.quoteChecker}>Audit your quote</Link>
          </Button>
        }
      />
    );
  }
  return (
    <>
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
          label="Lowest nearby"
          value={pack.lowestNearby ? formatLakhs(pack.lowestNearby.price) : "—"}
          hint={nearby.note}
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
          {nearby.status === "failed" && (
            <InfoNote icon={Store} className="rounded-lg border bg-card p-3 print:hidden">
              Nearby prices didn’t load, so the pack leaves them out.{" "}
              <button
                type="button"
                onClick={nearby.retry}
                className="font-semibold text-primary hover:underline"
              >
                Try again
              </button>
            </InfoNote>
          )}
          <PackDocument pack={pack} sourceNote={sourceNote} />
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
