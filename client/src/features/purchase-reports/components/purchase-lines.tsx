import { chargeLabel } from "@/lib/charge-labels";
import { formatRupees } from "@/lib/format";
import type { DiscountKind, PurchaseReport } from "@/services/fairquote";

const discountName: Record<DiscountKind, string> = {
  cash: "Cash discount",
  exchange: "Exchange bonus",
  corporate: "Corporate discount",
};

/** Every line of the invoice, behind one click. */
export function PurchaseLines({ report }: { report: Pick<PurchaseReport, "lines" | "discounts"> }) {
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-primary">See every line</summary>
      <dl className="mt-2 grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1 tabular-nums">
        {report.lines.map(({ code, amount }) => (
          <Line key={code} label={chargeLabel[code]} value={formatRupees(amount)} />
        ))}
        {report.discounts.map(({ kind, amount }) => (
          <Line key={kind} label={discountName[kind]} value={`− ${formatRupees(amount)}`} />
        ))}
      </dl>
    </details>
  );
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <>
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="text-right">{value}</dd>
  </>
);
