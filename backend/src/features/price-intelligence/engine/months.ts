/** ENGINE (pure): calendar months. A day is always the day in India (shared/utils/time.ts). */
import type { IsoDate } from "../../../shared/utils/types.js";
import type { Month } from "../models/market.model.js";

export const monthOf = (day: IsoDate): Month => day.slice(0, 7);
export const firstDay = (month: Month): IsoDate => `${month}-01`;

const indexOf = (month: Month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

export function addMonths(month: Month, count: number): Month {
  const index = indexOf(month) + count;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** How many months from the first to the last, both counted. */
export const monthsBetween = (from: Month, to: Month): number => indexOf(to) - indexOf(from) + 1;

export const monthsFrom = (from: Month, to: Month): Month[] =>
  Array.from({ length: Math.max(0, monthsBetween(from, to)) }, (_, n) => addMonths(from, n));
