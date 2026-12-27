"use client";

import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Scale } from "lucide-react";
import Link from "next/link";
import { parseAsString, useQueryState } from "nuqs";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { quoteComparisonQuery } from "@/services/fairquote";
import { ComparisonBoard } from "./components/comparison-board";
import { parsePicks } from "./lib/picks";

/** Two to four of the buyer's saved quotes side by side; which ones is in the address. */
export function QuoteComparisonPage() {
  const { sessionId } = useAuth();
  const [address] = useQueryState("quotes", parseAsString);
  const picks = parsePicks(address);
  const enough = picks.length >= 2 && picks.length <= 4;
  const { data, error, isPending } = useQuery({
    ...quoteComparisonQuery(sessionId, picks),
    enabled: enough && Boolean(sessionId),
  });
  const back = (
    <Button asChild variant="outline">
      <Link href={routes.savedQuotes}>
        <ArrowLeft /> Saved quotes
      </Link>
    </Button>
  );
  const problem = error
    ? `${error.message} It may have been removed.`
    : "Tick two to four of your saved quotes, then press Compare.";
  return (
    <>
      <PageHeader
        title="Compare your quotes"
        description="Every charge side by side. Only complete, valid quotes for the same purchase are ranked."
        actions={back}
      />
      {(!enough || error) && (
        <EmptyState icon={Scale} title="Nothing to compare" description={problem} action={back} />
      )}
      {enough && isPending && <CardSkeleton label="Comparing your quotes…" rows={8} />}
      {data && <ComparisonBoard comparison={data} />}
    </>
  );
}
