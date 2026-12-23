/**
 * POLICY (pure): what looks wrong about an ex-showroom price an admin enters. The one place for
 * it: the form, a file and a correction all ask here, with the car locked (see PriceCheck).
 */
import {
  assertStartsSoonEnough,
  isUnusual,
  UnusualAmountError,
} from "../../../shared/domain/admin-entry.js";
import { todayInIndia } from "../../../shared/utils/time.js";
import type { NewExShowroomPrice, PriceBefore, PriceCheck } from "../models/fair-price.model.js";

const inRupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export type Confirmation = {
  confirmUnusual: boolean;
  /** The warning the admin said yes to. If it reads differently now, they are asked again. */
  reviewedWarning?: string | null | undefined;
};

function askUnlessConfirmed(problem: string, { confirmUnusual, reviewedWarning }: Confirmation) {
  if (problem === "") return;
  // The warning names the amounts and dates compared, so a price published in between changes it.
  if (confirmUnusual && (reviewedWarning == null || reviewedWarning === problem)) return;
  throw new UnusualAmountError(problem);
}

/**
 * Refuses a start date far ahead. Asks to confirm an amount far from the price before it, a
 * car's first price (nothing to compare it with), and a start in the past.
 */
export function priceCheck(
  price: Pick<NewExShowroomPrice, "amount" | "effectiveFrom">,
  { now, ...confirmation }: Confirmation & { now: Date },
): PriceCheck {
  assertStartsSoonEnough(price.effectiveFrom, now);
  return (before) => {
    const problems = [
      amountProblem(price.amount, before),
      price.effectiveFrom < todayInIndia(now) &&
        `${price.effectiveFrom} is in the past, so prices since then change too. Check the date.`,
    ].filter((problem) => typeof problem === "string");
    askUnlessConfirmed(problems.join(" "), confirmation);
  };
}

/**
 * A corrected amount is compared with the price BEFORE the wrong one: the wrong amount itself
 * says nothing about what is normal. A car's first price has nothing before it, so there the
 * wrong one is all we have, and a second look costs one click.
 */
export function assertUsualCorrection(
  amount: number,
  before: PriceBefore,
  wrong: NonNullable<PriceBefore>,
  confirmation: Confirmation,
): void {
  askUnlessConfirmed(amountProblem(amount, before ?? wrong) ?? "", confirmation);
}

function amountProblem(amount: number, before: PriceBefore): string | null {
  if (!before) {
    return (
      `${inRupees.format(amount / 100)} is this car's first price here, so there is nothing to ` +
      "compare it with. Check the digits."
    );
  }
  if (!isUnusual(amount, before.amount)) return null;
  return (
    `${inRupees.format(amount / 100)} is far from the last price, ` +
    `${inRupees.format(before.amount / 100)}. Check the digits.`
  );
}
