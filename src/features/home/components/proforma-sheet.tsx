import { Check } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { formatLakhs, formatRupees } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  getSampleQuote,
  overchargeFor,
  summarizeQuote,
  type PriceLine,
} from "@/services/fairquote";

/** Delay (ms) for each step of the page-load sequence. */
const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

const SEQUENCE = { strikes: 500, circle: 1_150, notes: 1_450, total: 1_900, stamp: 2_350 };

/** Short pen notes for the lines the hero marks up. */
function penNote(line: PriceLine) {
  switch (line.id) {
    case "insurance":
      return `same cover ~${formatRupees(line.fairAmount)}`;
    case "accessories":
      return "didn't ask for these";
    case "handling":
      return "not a govt fee";
    default:
      return null;
  }
}

function PenNote({ children, at }: { children: ReactNode; at: number }) {
  return (
    <span
      className="block -rotate-2 font-hand text-[15px] leading-tight text-danger motion-safe:animate-ink-in"
      style={delay(at)}
    >
      {children}
    </span>
  );
}

function Struck({ children, at }: { children: ReactNode; at: number }) {
  return (
    <span className="relative inline-block text-muted-foreground">
      {children}
      <span
        aria-hidden
        className="absolute -inset-x-1.5 top-[52%] h-[2px] origin-left -rotate-[5deg] rounded-full bg-danger motion-safe:animate-pen-strike"
        style={delay(at)}
      />
    </span>
  );
}

function Circled({ children, at }: { children: ReactNode; at: number }) {
  return (
    <span className="relative inline-block">
      {children}
      <svg
        aria-hidden
        viewBox="0 0 100 40"
        preserveAspectRatio="none"
        className="pointer-events-none absolute -inset-x-3 -inset-y-2 h-[calc(100%+1rem)] w-[calc(100%+1.5rem)] -rotate-3 overflow-visible"
      >
        <path
          d="M8 22 C 6 6, 90 2, 95 18 C 99 33, 30 40, 10 30 C 2 26, 4 16, 16 10"
          pathLength={1}
          fill="none"
          stroke="var(--color-danger)"
          strokeWidth={2.2}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          strokeDasharray="1"
          className="motion-safe:animate-pen-circle"
          style={delay(at)}
        />
      </svg>
    </span>
  );
}

/**
 * The home hero: the sample dealer proforma as FairQuote marks it up. Every figure is
 * computed from the same sample quote the quote checker uses.
 */
export function ProformaSheet() {
  const quote = getSampleQuote();
  const summary = summarizeQuote(quote.lines);
  const lines = quote.lines.filter((line) => line.dealerAmount > 0);
  const fairTotal = summary.dealerTotal - summary.overcharge;
  const isFlagged = (line: PriceLine) => overchargeFor(line) > 0;
  // Optional add-ons are struck one after another in the load sequence.
  const strikeOrder = lines
    .filter((line) => isFlagged(line) && line.bucket === "optional")
    .map((line) => line.id);

  return (
    <figure className="relative mx-auto w-full max-w-[440px]">
      {/* The stack of papers underneath */}
      <div
        aria-hidden
        className="paper absolute inset-0 hidden translate-x-3 translate-y-2 rotate-[4deg] opacity-70 sm:block"
      />
      <div className="paper relative px-6 pb-8 pt-6 sm:px-8 lg:rotate-[1.5deg]">
        <div className="border-b border-dashed pb-4 pr-24">
          <p className="text-xs font-semibold text-muted-foreground">Proforma invoice, Hyderabad</p>
          <p className="mt-1 font-semibold">{quote.fair.variant.name}</p>
        </div>

        <ul className="divide-y divide-dashed text-sm">
          {lines.map((line) => {
            const note = penNote(line);
            const flagged = isFlagged(line);
            const amount = formatRupees(line.dealerAmount);
            const at = SEQUENCE.strikes + strikeOrder.indexOf(line.id) * 220;

            return (
              <li key={line.id} className="grid grid-cols-[1fr_auto] items-start gap-x-4 py-2.5">
                <span>{line.label}</span>
                <span className="text-right tabular-nums">
                  {!flagged && (
                    <span className="inline-flex items-center gap-1.5">
                      {amount}
                      <Check className="size-3.5 text-success" aria-label="fair" />
                    </span>
                  )}
                  {flagged && line.bucket === "optional" && <Struck at={at}>{amount}</Struck>}
                  {flagged && line.bucket === "range" && (
                    <Circled at={SEQUENCE.circle}>{amount}</Circled>
                  )}
                </span>
                {flagged && note && (
                  <span
                    className={cn(
                      "col-span-2 text-right",
                      line.bucket === "range" ? "mt-2.5" : "mt-0.5",
                    )}
                  >
                    <PenNote at={SEQUENCE.notes}>{note}</PenNote>
                  </span>
                )}
              </li>
            );
          })}
        </ul>

        <div className="mt-2 flex items-end justify-between border-t-2 border-ink pt-3">
          <span className="text-sm font-semibold">On-road total</span>
          <span className="text-right">
            <Struck at={SEQUENCE.total}>
              <span className="font-semibold tabular-nums">
                {formatRupees(summary.dealerTotal)}
              </span>
            </Struck>
            <span
              className="block -rotate-2 font-hand text-2xl font-bold leading-none text-danger motion-safe:animate-ink-in"
              style={delay(SEQUENCE.total + 250)}
            >
              ≈ {formatLakhs(fairTotal)}
            </span>
          </span>
        </div>

        <div
          className={cn(
            "absolute -top-5 right-3 rotate-[9deg] sm:-right-5",
            "motion-safe:animate-stamp",
          )}
          style={delay(SEQUENCE.stamp)}
        >
          <div className="rounded-md border-[3px] border-double border-success bg-card/80 px-3 py-1.5 text-center text-success backdrop-blur-[1px]">
            <p className="text-[10px] font-bold tracking-[0.18em]">CHECKED</p>
            <p className="font-display text-lg leading-tight tabular-nums">
              {formatRupees(summary.overcharge)}
            </p>
            <p className="text-[10px] font-semibold">to question</p>
          </div>
        </div>
      </div>
      <figcaption className="sr-only">
        A sample {quote.fair.variant.name} proforma of {formatRupees(summary.dealerTotal)}, marked
        up by FairQuote: {summary.flaggedLines.map((line) => line.label).join(", ")} are flagged,
        worth {formatRupees(summary.overcharge)} in total.
      </figcaption>
    </figure>
  );
}
