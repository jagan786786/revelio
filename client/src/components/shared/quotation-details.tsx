import { benefitLabel, chargeLabel } from "@/lib/charge-labels";
import { formatDay } from "@/lib/dates";
import { formatRupees } from "@/lib/format";
import type { QuotationVersion } from "@/services/fairquote";

/** A showroom's private quotation, line by line: the same for the showroom and the buyer. */
export function QuotationDetails({ quotation }: { quotation: QuotationVersion }) {
  const { charges, benefits, payable, validUntil, waitingDays } = quotation;
  const row = "flex justify-between gap-4";
  return (
    <div className="space-y-3 text-sm">
      <dl className="space-y-1.5">
        {charges.map(({ code, amount }) => (
          <div key={code} className={row}>
            <dt className="text-muted-foreground">{chargeLabel[code]}</dt>
            <dd className="tabular-nums">{formatRupees(amount)}</dd>
          </div>
        ))}
        {benefits.map((benefit, index) => (
          <div key={index} className={row}>
            <dt className="text-muted-foreground">
              {benefit.description}
              <span className="block text-xs">
                {benefitLabel[benefit.kind]}
                {benefit.conditions && `, only if: ${benefit.conditions}`}
              </span>
            </dt>
            <dd className="tabular-nums text-success">
              {benefit.conditions ? "up to " : ""}
              {formatRupees(benefit.value)}
            </dd>
          </div>
        ))}
        <div className={`${row} border-t pt-1.5 font-bold`}>
          <dt>On-road price for everyone</dt>
          <dd className="tabular-nums">{formatRupees(payable)}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        Stands until {formatDay(validUntil)}.{" "}
        {waitingDays === null
          ? "Ask about delivery."
          : waitingDays === 0
            ? "Delivery now."
            : `Delivery in about ${String(waitingDays)} days.`}
      </p>
    </div>
  );
}
