/**
 * Checks shared by everything admins enter with dates and amounts (prices, quotes), so a slip
 * of the finger is caught before buyers see it.
 */
import { DomainError } from "../errors/problem.js";
import { todayInIndia } from "../utils/time.js";
import type { IsoDate } from "../utils/types.js";

/** How far ahead a price or quote may start. A year typed wrong lands well past this. */
export const MAX_DAYS_AHEAD = 90;
/** More than this far from what we expected (15%) needs a second look. */
export const UNUSUAL_SHARE = 0.15;

const DAY_MS = 86_400_000;

export class EntryDateError extends DomainError {
  readonly code = "date_out_of_range";
  readonly status = 422;
}

/** The amount looks wrong. The admin can send it again with `confirmUnusual: true`. */
export class UnusualAmountError extends DomainError {
  readonly code = "unusual_amount";
  readonly status = 422;
  constructor(
    message: string,
    /** In a file: what a yes to this row must quote (see price-policy). */
    readonly approval: string | null = null,
  ) {
    super(message);
  }
}

/** Only one correction or withdrawal of a version wins; the other sees this. */
export class AlreadyWithdrawnError extends DomainError {
  readonly code = "already_withdrawn";
  readonly status = 409;
  constructor(what: string) {
    super(`This ${what} was already withdrawn. Reload the list.`);
  }
}

export class RecordNotFoundError extends DomainError {
  readonly code = "record_not_found";
  readonly status = 404;
  constructor(what: string, id: string | number) {
    super(`No ${what} #${id}.`);
  }
}

export function assertStartsSoonEnough(startsOn: IsoDate, now: Date): void {
  const latest = todayInIndia(new Date(now.getTime() + MAX_DAYS_AHEAD * DAY_MS));
  if (startsOn > latest) {
    throw new EntryDateError(
      `The start date ${startsOn} is more than ${MAX_DAYS_AHEAD} days away. Check the year.`,
    );
  }
}

export function assertNotInFuture(what: string, date: IsoDate, now: Date): void {
  if (date > todayInIndia(now)) throw new EntryDateError(`${what} can't be in the future.`);
}

export function isUnusual(amount: number, expected: number): boolean {
  return expected > 0 && Math.abs(amount - expected) / expected > UNUSUAL_SHARE;
}

export type VersionState = "current" | "upcoming" | "past" | "withdrawn";

/** Where a dated version stands today. `validUntil` is the first day it no longer applies. */
export function versionState(
  version: { validFrom: IsoDate; validUntil: IsoDate | null; withdrawnAt: Date | null },
  today: IsoDate,
): VersionState {
  if (version.withdrawnAt) return "withdrawn";
  if (version.validFrom > today) return "upcoming";
  return version.validUntil === null || version.validUntil > today ? "current" : "past";
}
