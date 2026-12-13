import { IndianRupee, ListChecks, Store, Wallet } from "lucide-react";

import { StatGrid, StatTile } from "@/components/shared/stat-tile";
import { formatLakhRange, formatLakhs, formatRupees } from "@/lib/format";
import type { PriceCheckRecord } from "@/providers/workspace-store";
import { rankShowrooms, summarizeQuote, type QuoteCheck } from "@/services/fairquote";

const LAKH = 100_000;

type SummaryTilesProps = {
  latest: PriceCheckRecord | undefined;
  quoteCheck: QuoteCheck | null;
  budgetLakh: number | null;
  variantId: string;
};

/** The purchase in four numbers: fair price, budget, the audited quote and the best dealer. */
export function SummaryTiles({ latest, quoteCheck, budgetLakh, variantId }: SummaryTilesProps) {
  const best = rankShowrooms(variantId)[0];
  const audit = quoteCheck ? summarizeQuote(quoteCheck.lines) : null;

  const budget = (() => {
    if (budgetLakh === null)
      return { value: "Not set", hint: "Add it in Settings", tone: "neutral" as const };
    if (!latest)
      return {
        value: formatLakhs(budgetLakh * LAKH),
        hint: "Price a car to compare",
        tone: "neutral" as const,
      };
    const gap = budgetLakh * LAKH - latest.fairHigh;
    return gap >= 0
      ? {
          value: formatLakhs(budgetLakh * LAKH),
          hint: `${formatRupees(gap)} to spare`,
          tone: "success" as const,
        }
      : {
          value: formatLakhs(budgetLakh * LAKH),
          hint: `${formatRupees(-gap)} over budget`,
          tone: "danger" as const,
        };
  })();

  return (
    <StatGrid>
      <StatTile
        icon={IndianRupee}
        label="Fair on-road"
        value={latest ? formatLakhRange(latest.fairLow, latest.fairHigh) : "—"}
        hint={latest ? latest.variantName : "No car priced yet"}
      />
      <StatTile
        icon={Wallet}
        tone={budget.tone}
        label="Your budget"
        value={budget.value}
        hint={budget.hint}
      />
      <StatTile
        icon={ListChecks}
        tone={audit ? (audit.overcharge > 0 ? "danger" : "success") : "neutral"}
        label="Above fair on your quote"
        value={audit ? formatRupees(audit.overcharge) : "—"}
        hint={
          audit ? `${String(audit.flaggedLines.length)} lines to question` : "Audit a quote to see"
        }
      />
      <StatTile
        icon={Store}
        tone="success"
        label="Best nearby"
        value={best ? formatLakhs(best.effectivePrice) : "—"}
        hint={best?.name}
      />
    </StatGrid>
  );
}
