"use client";

import { useRef, useState } from "react";

import type { QuoteRecord } from "@/services/fairquote";
import { ImportQuotes } from "./import-quotes";
import { PublishOfferForm } from "./publish-offer-form";
import { QuoteHistory } from "./quote-history";

/** Record quotes one by one or from a file, and fix the ones already recorded. */
export function OffersScreen() {
  const [correcting, setCorrecting] = useState<QuoteRecord | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={formRef} className="scroll-mt-20">
        <PublishOfferForm
          key={correcting?.id ?? "new"} // a fresh form for each quote being corrected
          correcting={correcting}
          onDone={() => setCorrecting(null)}
        />
      </div>
      {!correcting && <ImportQuotes />}
      <QuoteHistory
        onCorrect={(quote) => {
          setCorrecting(quote);
          formRef.current?.scrollIntoView({ block: "start" });
        }}
      />
    </>
  );
}
