/**
 * ENGINE (pure): does a quote an admin typed look like a slip of the finger? Compares it with
 * the fair price for the same car and place. Being expensive is not a mistake (that is what
 * buyers want to see), so only amounts far outside the possible are pointed out.
 */
import { isUnusual, UNUSUAL_SHARE } from "../../../shared/domain/admin-entry.js";
import type { FairPriceForShowrooms, LineAudit, OfferCharge } from "../models/showroom.model.js";

/** Extras a showroom adds: any amount is possible, so they are left out of the total. */
const OPTIONAL = new Set(["accessories", "handling", "extended_warranty"]);

const inRupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const rupeesOf = (paise: number) => inRupees.format(paise / 100);

/** One sentence per amount that looks wrong. Empty = plausible. */
export function unusualAmounts(
  charges: OfferCharge[],
  audit: LineAudit,
  fair: FairPriceForShowrooms,
): string[] {
  const problems: string[] = [];

  const quotedExShowroom = charges.find((charge) => charge.code === "ex_showroom")?.amount;
  const listExShowroom = audit.lines.find((line) => line.code === "ex_showroom")?.fairAmount;
  if (
    quotedExShowroom !== undefined &&
    listExShowroom !== undefined &&
    isUnusual(quotedExShowroom, listExShowroom)
  ) {
    problems.push(
      `Ex-showroom ${rupeesOf(quotedExShowroom)} is far from the list price, ${rupeesOf(listExShowroom)}.`,
    );
  }

  const total = charges
    .filter((charge) => !OPTIONAL.has(charge.code))
    .reduce((sum, charge) => sum + charge.amount, 0);
  if (
    total < fair.onRoad.low * (1 - UNUSUAL_SHARE) ||
    total > fair.onRoad.high * (1 + UNUSUAL_SHARE)
  ) {
    problems.push(
      `The total without extras, ${rupeesOf(total)}, is far from the fair on-road price, ` +
        `${rupeesOf(fair.onRoad.low)} to ${rupeesOf(fair.onRoad.high)}.`,
    );
  }
  return problems;
}
