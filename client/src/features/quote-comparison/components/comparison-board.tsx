import { Scale } from "lucide-react";
import Link from "next/link";

import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { discountLabel, savedQuoteHref } from "@/features/saved-quotes";
import { formatDay } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ComparedQuote, QuoteComparison } from "@/services/fairquote";
import { explain } from "../lib/exclusion";

/** One column per quote, one row per charge. Scrolls sideways on a phone; the names stay. */
export function ComparisonBoard({ comparison: { quotes, rows } }: { comparison: QuoteComparison }) {
  const conditional = quotes.some((quote) => quote.conditional.length > 0);
  const cell = "px-3 py-3 text-right align-top tabular-nums";
  const name =
    "sticky left-0 z-10 min-w-36 bg-card py-3 pl-5 pr-3 text-left align-top font-medium sm:pl-6";
  return (
    <SectionCard
      id="quote-comparison"
      icon={Scale}
      title="Side by side"
      description={quotes[0]?.variantName}
      bodyClassName="overflow-x-auto p-0 sm:p-0"
    >
      <table className="w-full text-sm">
        <caption className="sr-only">Your saved quotes, charge by charge</caption>
        <thead>
          <tr className="border-b align-top">
            <th scope="col" className={name}>
              Quote
            </th>
            {quotes.map((quote) => (
              <th
                key={`${quote.quoteId}:${String(quote.version)}`}
                scope="col"
                className="min-w-40 px-3 py-3 text-right"
              >
                <ColumnHead quote={quote} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.code} className={cn(row.differs && "bg-warning-soft/40")}>
              <th scope="row" className={cn(name, row.differs && "bg-[inherit]")}>
                {row.label}
                {row.differs && <span className="sr-only"> (differs)</span>}
              </th>
              {row.amounts.map((amount, column) => (
                <td key={column} className={cell}>
                  {amount === null ? (
                    <span className="font-semibold text-danger">Not on the quote</span>
                  ) : (
                    formatRupees(amount)
                  )}
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <th scope="row" className={name}>
              Discount
            </th>
            {quotes.map((quote, column) => (
              <td key={column} className={cell}>
                {quote.discount > 0 ? `− ${formatRupees(quote.discount)}` : "None"}
              </td>
            ))}
          </tr>
          <tr className="font-extrabold">
            <th scope="row" className={cn(name, "font-extrabold")}>
              To pay
            </th>
            {quotes.map((quote, column) => (
              <td key={column} className={cn(cell, "text-base")}>
                {formatRupees(quote.payable)}
              </td>
            ))}
          </tr>
          {conditional && (
            <tr>
              <th scope="row" className={name}>
                Only if you qualify
              </th>
              {quotes.map((quote, column) => (
                <td key={column} className={cn(cell, "text-muted-foreground")}>
                  {quote.conditional.length === 0 && "None"}
                  {quote.conditional.map(({ kind, amount }) => (
                    <span key={kind} className="block">
                      {discountLabel[kind]} {formatRupees(amount)}
                    </span>
                  ))}
                </td>
              ))}
            </tr>
          )}
          <tr>
            <th scope="row" className={name}>
              Valid until
            </th>
            {quotes.map((quote, column) => (
              <td key={column} className={cell}>
                {quote.expiresOn ? formatDay(quote.expiresOn) : "Not on the quote"}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </SectionCard>
  );
}

function ColumnHead({ quote }: { quote: ComparedQuote }) {
  return (
    <div className="space-y-1.5 font-normal">
      <Link
        href={savedQuoteHref(quote.quoteId, quote.version)}
        className="block font-bold hover:underline"
      >
        {quote.name}
      </Link>
      <p className="text-xs text-muted-foreground">
        {quote.dealerName && `${quote.dealerName}, `}
        {formatDay(quote.quotedOn)}, version {quote.version}
      </p>
      {quote.rank === null ? (
        <>
          <Badge variant="muted">Not ranked</Badge>
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {quote.excluded.map((reason) => (
              <li key={reason.code}>{explain(reason)}</li>
            ))}
          </ul>
        </>
      ) : quote.more === 0 ? (
        <Badge variant="success">Lowest</Badge>
      ) : (
        <Badge variant="warning">{formatRupees(quote.more ?? 0)} more</Badge>
      )}
    </div>
  );
}
