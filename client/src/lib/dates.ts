const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Today's date in India as YYYY-MM-DD, whatever the device's time zone. `toISOString()` gives
 * the UTC date, which is still yesterday between midnight and 05:30 IST.
 */
export function todayInIndia(now: Date = new Date()): string {
  return indiaDate.format(now); // en-CA formats as YYYY-MM-DD
}

const day = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC", // a calendar date has no time zone: show it exactly as written
});
const moment = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

/** "2026-12-24" → "24 Dec 2026" */
export const formatDay = (date: string) => day.format(new Date(`${date}T00:00:00Z`));

/** An instant, in Indian time: "24 Dec, 6:05 pm" */
export const formatMoment = (iso: string) => moment.format(new Date(iso));

/** `days` after the date (negative = before). */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** `until` is the first day it no longer applies, so the last day shown is the one before. */
export function formatPeriod(from: string, until: string | null): string {
  return until === null
    ? `From ${formatDay(from)}`
    : `${formatDay(from)} to ${formatDay(addDays(until, -1))}`;
}

/** Whole days from an instant until now. */
export const daysSince = (iso: string, now: Date = new Date()) =>
  Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 86_400_000));
