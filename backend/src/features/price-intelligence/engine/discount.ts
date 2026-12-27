/** ENGINE (pure): the money off that everybody gets. */
import type { Benefit } from "../../../shared/domain/benefits.js";

/**
 * Cash discounts without a condition. Exchange and corporate money, and things that come with the car,
 * are for some buyers only or aren't money, so they are left out. Null when the quote names no such
 * discount: we don't know that there was none.
 */
export function unconditionalCash(benefits: readonly Benefit[]): number | null {
  const cash = benefits.filter(
    (benefit) => benefit.kind === "cash_discount" && benefit.conditions === null,
  );
  return cash.length === 0 ? null : cash.reduce((sum, benefit) => sum + benefit.value, 0);
}
