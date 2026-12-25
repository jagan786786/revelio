"use client";

import { FileCheck2, FolderHeart, RefreshCw, Scale } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadMore } from "@/components/shared/load-more";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { routes } from "@/config/navigation";
import { formatDay, todayInIndia } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import type { SavedQuoteSummary } from "@/services/fairquote";
import { useSavedQuotes } from "../hooks/use-saved-quotes";
import { comparisonHref, savedQuoteHref } from "../lib/links";

const MOST = 4;

export function QuoteList() {
  const { quotes, loading, failed, retry, more } = useSavedQuotes();
  const [picked, setPicked] = useState<string[]>([]);
  // One removed on another device is no longer picked.
  const chosen = quotes.filter((quote) => picked.includes(quote.id));
  const toggle = (id: string) =>
    setPicked((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id]));

  return (
    <>
      <PageHeader
        title="Saved quotes"
        description="Your dealers’ quotes, on every device you sign in on. Tick two to four to compare them."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href={routes.quoteChecker}>
                <FileCheck2 /> Add a quote
              </Link>
            </Button>
            {chosen.length >= 2 ? (
              <Button asChild>
                <Link
                  href={comparisonHref(
                    chosen.map((q) => ({ quoteId: q.id, version: q.currentVersion })),
                  )}
                >
                  <Scale /> Compare {chosen.length}
                </Link>
              </Button>
            ) : (
              <Button disabled>
                <Scale /> Compare
              </Button>
            )}
          </>
        }
      />
      {loading && <CardSkeleton label="Loading your quotes…" rows={3} />}
      {failed && (
        <EmptyState
          icon={RefreshCw}
          title="Your quotes didn’t load"
          description="Please try again."
          action={<Button onClick={retry}>Try again</Button>}
        />
      )}
      {!loading && !failed && quotes.length === 0 && (
        <EmptyState
          icon={FolderHeart}
          title="No saved quotes yet"
          description="Audit a dealer’s quote, then press “Save quote” under the result."
          action={
            <Button asChild>
              <Link href={routes.quoteChecker}>Audit a quote</Link>
            </Button>
          }
        />
      )}
      {quotes.length > 0 && (
        <SectionCard
          id="saved-quotes"
          icon={FolderHeart}
          title="Your quotes"
          description="Newest first"
          bodyClassName="p-0 sm:p-0"
        >
          <ul className="divide-y">
            {quotes.map((quote) => (
              <QuoteRow
                key={quote.id}
                quote={quote}
                picked={picked.includes(quote.id)}
                full={chosen.length >= MOST}
                onToggle={() => toggle(quote.id)}
              />
            ))}
          </ul>
          <LoadMore label="Show older quotes" {...more} />
        </SectionCard>
      )}
    </>
  );
}

function QuoteRow({
  quote,
  picked,
  full,
  onToggle,
}: {
  quote: SavedQuoteSummary;
  picked: boolean;
  /** Four are picked already. */
  full: boolean;
  onToggle: () => void;
}) {
  const expired = quote.expiresOn !== null && quote.expiresOn < todayInIndia();
  return (
    <li className="flex items-start gap-4 px-5 py-4 sm:px-6">
      <input
        type="checkbox"
        aria-label={`Compare ${quote.name}`}
        className="mt-1 size-4 accent-primary"
        checked={picked}
        disabled={!picked && full}
        onChange={onToggle}
      />
      <div className="min-w-0 flex-1">
        <h3 className="font-bold">
          <Link href={savedQuoteHref(quote.id)} className="hover:underline">
            {quote.name}
          </Link>
        </h3>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {quote.variantName}
          {quote.dealerName && ` · ${quote.dealerName}`}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Quoted {formatDay(quote.quotedOn)}
          {quote.currentVersion > 1 && ` · version ${String(quote.currentVersion)}`}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {!quote.complete && <Badge variant="warning">Leaves charges out</Badge>}
          {expired && <Badge variant="muted">Expired</Badge>}
        </div>
      </div>
      <p className="shrink-0 text-right font-extrabold tabular-nums">
        {formatRupees(quote.payable)}
      </p>
    </li>
  );
}
