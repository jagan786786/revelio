"use client";

import {
  ArrowLeft,
  ClipboardCheck,
  FileX2,
  ListChecks,
  PencilLine,
  RefreshCcw,
  Scale,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { AuditedLinesTable } from "@/components/shared/audited-lines-table";
import { CardSkeleton } from "@/components/shared/card-skeleton";
import { EmptyState } from "@/components/shared/empty-state";
import { InfoNote } from "@/components/shared/info-note";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { routes } from "@/config/navigation";
import { fairAmounts, ReportPrice } from "@/features/price-reports";
import { ReportPurchaseLink } from "@/features/purchase-reports";
import { formatDay, formatMoment } from "@/lib/dates";
import { formatLakhRange, formatRupees } from "@/lib/format";
import { boughtAs } from "@/lib/owner-type";
import { summarizeQuote, type SavedQuote } from "@/services/fairquote";
import { useRemoveQuote, useSavedQuote } from "../hooks/use-saved-quotes";
import { discountLabel } from "../lib/discounts";
import { comparisonHref, savedQuoteHref } from "../lib/links";
import { Recheck } from "./recheck";

type QuoteDetailProps = {
  id: string;
  /** Null = the current one. */
  version: number | null;
  onVersion: (version: number | null) => void;
  onClose: () => void;
};

export function QuoteDetail({ id, version, onVersion, onClose }: QuoteDetailProps) {
  const { data: quote, error, isPending } = useSavedQuote(id, version);
  const back = (
    <Button variant="ghost" onClick={onClose}>
      <ArrowLeft /> All saved quotes
    </Button>
  );
  if (isPending) return <CardSkeleton label="Opening your quote…" />;
  if (error) {
    return (
      <EmptyState
        icon={FileX2}
        title="We can’t open this quote"
        description={`${error.message} It may have been removed on another device.`}
        action={back}
      />
    );
  }
  const current = quote.version === quote.currentVersion;
  const facts = `${quote.variantName}, ${boughtAs[quote.check.fair.ownerType]}, pincode ${quote.check.fair.pincode}`;
  return (
    <>
      <PageHeader title={quote.name} description={facts} actions={back} />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px] [&>*]:min-w-0">
        <div className="space-y-4">
          {!current && (
            <InfoNote icon={RefreshCcw} className="rounded-lg border bg-card p-3">
              This is version {quote.version}, as you saved it then.{" "}
              <button
                type="button"
                onClick={() => onVersion(null)}
                className="font-semibold text-primary hover:underline"
              >
                Open the latest
              </button>
            </InfoNote>
          )}
          {quote.missing.length > 0 && (
            <InfoNote icon={FileX2} tone="danger">
              Not on this quote: {quote.missing.join(", ")}. Ask the dealer for them before you
              compare totals.
            </InfoNote>
          )}
          <SectionCard
            id="saved-lines"
            icon={ListChecks}
            title="Line by line"
            description={`Against the fair price on ${formatMoment(quote.savedAt)}`}
          >
            {/* Only what is on the paper: a missing charge isn't a fair ₹0, and is named above. */}
            <AuditedLinesTable
              lines={quote.check.lines.filter((line) =>
                quote.details.listedLines.includes(line.id),
              )}
            />
          </SectionCard>
          <ReportPrice
            subject={{
              purchase: quote.check.fair,
              on: { type: "saved_quote", quoteId: quote.id, version: quote.version },
              amounts: fairAmounts(quote.check.lines),
            }}
          />
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24">
          <Totals quote={quote} />
          <SectionCard id="saved-actions" title="What next">
            <div className="grid gap-2">
              <Button asChild>
                <Link href={savedQuoteHref(quote.id, quote.version, routes.negotiationPack)}>
                  <ClipboardCheck /> Negotiation pack
                </Link>
              </Button>
              {current && (
                <Button asChild variant="outline">
                  <Link href={savedQuoteHref(quote.id, undefined, routes.quoteChecker)}>
                    <PencilLine /> Edit as a new version
                  </Link>
                </Button>
              )}
              {quote.versions.length > 1 && (
                <>
                  <VersionPicker quote={quote} onVersion={onVersion} />
                  <Button asChild variant="outline">
                    <Link
                      href={comparisonHref(
                        quote.versions
                          .slice(-4)
                          .map((one) => ({ quoteId: quote.id, version: one.version })),
                      )}
                    >
                      <Scale /> Compare its versions
                    </Link>
                  </Button>
                </>
              )}
              <ReportPurchaseLink
                quote={{ type: "saved_quote", quoteId: quote.id, version: quote.version }}
              />
              <RemoveQuote quote={quote} onRemoved={onClose} />
            </div>
          </SectionCard>
          {current && <Recheck quote={quote} onSaved={() => onVersion(null)} />}
        </aside>
      </div>
    </>
  );
}

function Totals({ quote }: { quote: SavedQuote }) {
  const { check, details } = quote;
  const { dealerTotal } = summarizeQuote(check.lines);
  const taken = details.discounts.filter((discount) => discount.applies);
  const open = details.discounts.filter((discount) => !discount.applies);
  return (
    <SectionCard
      id="saved-totals"
      title="What you’d pay"
      description={[details.dealerName, `quoted ${formatDay(details.quotedOn)}`]
        .filter(Boolean)
        .join(", ")}
    >
      <dl className="space-y-2 text-sm">
        <Row label="Charges" value={formatRupees(dealerTotal)} />
        {taken.map(({ kind, amount }) => (
          <Row key={kind} label={discountLabel[kind]} value={`− ${formatRupees(amount)}`} />
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t pt-2">
          <dt className="font-semibold">To pay</dt>
          <dd className="text-xl font-extrabold tabular-nums">{formatRupees(quote.payable)}</dd>
        </div>
        <Row
          label="Fair on-road"
          value={formatLakhRange(check.fair.fairLow, check.fair.fairHigh)}
        />
        <Row
          label="Valid until"
          value={details.expiresOn ? formatDay(details.expiresOn) : "Not on the quote"}
        />
      </dl>
      {open.map(({ kind, amount }) => (
        <p key={kind} className="mt-3 text-xs text-muted-foreground">
          {discountLabel[kind]} of {formatRupees(amount)}: only if you qualify, so it isn’t taken
          off.
        </p>
      ))}
    </SectionCard>
  );
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline justify-between gap-3">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="font-semibold tabular-nums">{value}</dd>
  </div>
);

function VersionPicker({
  quote,
  onVersion,
}: {
  quote: SavedQuote;
  onVersion: (version: number | null) => void;
}) {
  return (
    <Select
      value={String(quote.version)}
      onValueChange={(next) =>
        onVersion(Number(next) === quote.currentVersion ? null : Number(next))
      }
    >
      <SelectTrigger aria-label="Version" className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {quote.versions.map((one) => (
          <SelectItem key={one.version} value={String(one.version)}>
            Version {one.version}: {formatRupees(one.payable)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function RemoveQuote({ quote, onRemoved }: { quote: SavedQuote; onRemoved: () => void }) {
  const [asking, setAsking] = useState(false);
  const remove = useRemoveQuote(onRemoved);
  if (!asking) {
    return (
      <Button variant="ghost" onClick={() => setAsking(true)}>
        <Trash2 /> Remove
      </Button>
    );
  }
  return (
    <div role="group" aria-label={`Remove ${quote.name}?`} className="space-y-2 text-sm">
      <p>Remove this quote and all its versions?</p>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={remove.isPending}
          onClick={() => remove.mutate(quote.id)}
        >
          Remove it
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
