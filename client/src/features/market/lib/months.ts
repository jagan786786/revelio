import { todayInIndia } from "@/lib/dates";

/** This month in India, "2026-12". */
export const thisMonth = (now?: Date) => todayInIndia(now).slice(0, 7);

/** `count` months later (negative = earlier). */
export function addMonths(month: string, count: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count;
  return `${String(Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** The last `count` months, this one included. */
export const lastMonths = (count: number, now?: Date) => {
  const to = thisMonth(now);
  return { from: addMonths(to, 1 - count), to };
};

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat("en-IN", { ...options, timeZone: "UTC" });
  return (month: string) => formatter.format(new Date(`${month}-01T00:00:00Z`));
};
/** "2026-12" → "Dec 2026" */
export const formatMonth = format({ month: "short", year: "numeric" });
const monthOnly = format({ month: "short" });
/** For the chart, where room is short: "2026-12" → "Dec ’26" */
export const shortMonth = (month: string) => `${monthOnly(month)} ’${month.slice(2, 4)}`;
/** "2026-12" → "December" */
export const monthName = format({ month: "long" });
