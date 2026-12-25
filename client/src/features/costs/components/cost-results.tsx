import { Landmark, PiggyBank } from "lucide-react";

import { InfoNote } from "@/components/shared/info-note";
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

type OwnershipResultProps = {
  cost: OwnershipEstimate;
  /** On a loan that runs longer. Not a cost: the whole price is in the total already. */
  stillOwed: number;
};

export function OwnershipResult({ cost, stillOwed }: OwnershipResultProps) {
  const years = `${String(cost.years)} years`;
  return (
    <SectionCard
      id="ownership-result"
      icon={PiggyBank}
      title={`Over ${years}`}
      description={`${formatRupees(cost.perMonth)} a month, ${perKm.format(cost.perKm)} a kilometre`}
    >
      <p className="font-display text-4xl leading-none">{formatRupees(cost.total)}</p>
      <Lines
        lines={[
          ["On-road price", formatRupees(cost.purchase)],
          [
            stillOwed > 0 ? `Loan interest in ${years}` : "Loan interest",
            formatRupees(cost.loanInterest),
          ],
          ["Fuel or power", formatRupees(cost.energy)],
          ["Insurance renewals", formatRupees(cost.insurance)],
          ["Servicing", formatRupees(cost.servicing)],
          ["Resale value", `− ${formatRupees(cost.resale)}`],
        ]}
      />
      {stillOwed > 0 && (
        <InfoNote icon={Landmark} className="mt-4 rounded-md bg-muted/60 p-3">
          You still owe <strong>{formatRupees(stillOwed)}</strong> on the loan after {years}. It
          isn’t added here, because the whole price is. If you sell the car then, pay it off first.
        </InfoNote>
      )}
      <Assumptions items={cost.assumptions} />
    </SectionCard>
  );
}
