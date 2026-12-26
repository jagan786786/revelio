/**
 * Dates as India sees them. Servers run in UTC; buyers and tax rules work in IST.
 */
import type { IsoDate } from "./types.js";

/** Injected wherever "now" matters, so tests can fix the time. */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();

const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Today's date in India. Servers run in UTC, and between midnight and 05:30 IST the UTC
 * date is still yesterday, which would price a buyer's quote against the wrong day.
 */
export function todayInIndia(now: Date): IsoDate {
  return indiaDate.format(now); // en-CA formats as YYYY-MM-DD
}

const indiaTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** "Sat, 9 Jan, 10:30 am": a moment, as a message to someone in India says it. */
export const timeInIndia = (at: Date): string => indiaTime.format(at);

/**
 * Whole seconds from `now` until `date` ends in India (midnight IST, which is UTC+05:30
 * all year). 0 once the day is over.
 */
export function secondsLeftInIndiaDay(date: IsoDate, now: Date): number {
  const endOfDay = Date.parse(`${date}T00:00:00+05:30`) + 24 * 60 * 60 * 1000;
  return Math.max(0, Math.floor((endOfDay - now.getTime()) / 1000));
}
