import { Landmark, PiggyBank } from "lucide-react";

import { SectionCard } from "@/components/shared/section-card";
import { formatRupees } from "@/lib/format";
import type { LoanEstimate, OwnershipEstimate } from "@/services/fairquote";

function Lines({ lines }: { lines: [label: string, value: string][] }) {
  return (
    <dl className="mt-4 space-y-2 border-t pt-4 text-sm">
      {lines.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Assumptions({ items }: { items: string[] }) {
  return (
    <ul className="mt-4 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function LoanResult({ loan }: { loan: LoanEstimate }) {
  return (
    <SectionCard id="loan-result" icon={Landmark} title="Each month">
      <p className="font-display text-4xl leading-none">{formatRupees(loan.monthly)}</p>
      <Lines
        lines={[
          ["Borrowed", formatRupees(loan.loan)],
          ["Total interest", formatRupees(loan.totalInterest)],
          ["Total repayment", formatRupees(loan.totalRepayment)],
        ]}
      />
      <Assumptions items={loan.assumptions} />
    </SectionCard>
  );
}

const perKm = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
});

export function OwnershipResult({ cost }: { cost: OwnershipEstimate }) {
  return (
    <SectionCard
      id="ownership-result"
      icon={PiggyBank}
      title={`Over ${String(cost.years)} years`}
      description={`${formatRupees(cost.perMonth)} a month, ${perKm.format(cost.perKm)} a kilometre`}
    >
      <p className="font-display text-4xl leading-none">{formatRupees(cost.total)}</p>
      <Lines
        lines={[
          ["On-road price", formatRupees(cost.purchase)],
          ["Loan interest", formatRupees(cost.loanInterest)],
          ["Fuel or power", formatRupees(cost.energy)],
          ["Insurance renewals", formatRupees(cost.insurance)],
          ["Servicing", formatRupees(cost.servicing)],
          ["Resale value", `− ${formatRupees(cost.resale)}`],
        ]}
      />
      <Assumptions items={cost.assumptions} />
    </SectionCard>
  );
}
