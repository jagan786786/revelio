/**
 * Money is integer paise and rates are integer basis points, so price maths never touches
 * fractional numbers. Floats cannot store 0.1 exactly; across a lakh-rupee invoice those
 * errors become a rupee that doesn't add up, which is exactly what a buyer checking a
 * dealer's proforma would notice.
 *
 * Both are branded numbers: the compiler stops a raw rupee amount or a percentage from
 * being passed where paise or basis points are expected.
 */

/** An amount in paise (1 rupee = 100 paise). Always a safe integer. */
export type Paise = number & { readonly __brand: "Paise" };

/** A rate in hundredths of a percent: 1400 bps = 14%. */
export type BasisPoints = number & { readonly __brand: "BasisPoints" };

const PAISE_PER_RUPEE = 100;
const BASIS_POINTS_PER_WHOLE = 10_000;

export function paise(value: number): Paise {
  if (!Number.isSafeInteger(value)) throw new RangeError(`Not a whole number of paise: ${value}`);
  return value as Paise;
}

export function rupees(value: number): Paise {
  return paise(value * PAISE_PER_RUPEE);
}

export function basisPoints(value: number): BasisPoints {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Not a valid basis-point rate: ${value}`);
  }
  return value as BasisPoints;
}

/** `rate` applied to `amount`, rounded to the nearest paisa (halves away from zero). */
export function percentOf(amount: Paise, rate: BasisPoints): Paise {
  return paise(divideRoundHalfAway(amount * rate, BASIS_POINTS_PER_WHOLE));
}

/** Rounds to the nearest whole rupee. Statutory charges in India are collected in rupees. */
export function roundToRupee(amount: Paise): Paise {
  return paise(divideRoundHalfAway(amount, PAISE_PER_RUPEE) * PAISE_PER_RUPEE);
}

export function sum(amounts: readonly Paise[]): Paise {
  return paise(amounts.reduce((total, amount) => total + amount, 0));
}

/** "14%", "2.49%": used in human-readable rule descriptions. */
export function formatRate(rate: BasisPoints): string {
  return `${String(rate / 100)}%`;
}

const indianNumber = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** "₹12,34,567" or "₹1,500.50": for logs and rule descriptions, never for arithmetic. */
export function formatPaise(amount: Paise): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}₹${indianNumber.format(Math.abs(amount) / PAISE_PER_RUPEE)}`;
}

function divideRoundHalfAway(numerator: number, divisor: number): number {
  const magnitude = Math.floor((Math.abs(numerator) + divisor / 2) / divisor);
  return numerator < 0 ? -magnitude : magnitude;
}
