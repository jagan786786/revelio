"use client";

import { ClipboardCheck, FileCheck2, MessageCircle, Printer } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";

import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { useCopyToClipboard } from "@/hooks/use-copy-to-clipboard";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { getSampleQuote } from "@/services/fairquote";
import { buildNegotiationPack } from "./build-pack";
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
        eyebrow="Your negotiation pack"
        title="A calm, clear plan for the showroom."
        description="A summary you can check on your phone or print before you go."
        className="print:hidden"
        actions={
          <Button variant="outline" onClick={() => window.print()}>
            <Printer />
            Print or save PDF
          </Button>
        }
      />
      <div className="mx-auto max-w-3xl space-y-4">
        {usingSample && (
          <InfoNote icon={FileCheck2} className="rounded-lg border bg-card p-3 print:hidden">
            This pack uses a sample quote.{" "}
            <Link href={routes.quoteChecker} className="font-semibold text-primary hover:underline">
              Check your own quote
            </Link>{" "}
            to build one for your car.
          </InfoNote>
        )}
        <PackDocument pack={pack} />
        <div className="flex flex-col gap-3 sm:flex-row print:hidden">
          <Button asChild>
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle />
              Share on WhatsApp
            </a>
          </Button>
          <Button variant="outline" onClick={() => copy(pack.script.join("\n"), "Script copied")}>
            <ClipboardCheck />
            Copy script
          </Button>
        </div>
      </div>
    </>
  );
}
