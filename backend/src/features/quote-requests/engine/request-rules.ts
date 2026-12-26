/**
 * ENGINE (pure): the rules about time. When a request takes answers, how long a quotation must stand,
 * and when one can still be chosen. Repositories ask it again with the rows locked.
 */
import { todayInIndia } from "../../../shared/utils/time.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import {
  DeadlineError,
  NotSelectableError,
  QuotationNotValidError,
  RequestNotOpenError,
  StaleResponseError,
} from "../errors/quote-request.errors.js";
import type { RequestFacts, RequestState } from "../models/quote-request.model.js";

const HOUR = 60 * 60 * 1_000;
export const MIN_DEADLINE_HOURS = 4;
export const MAX_DEADLINE_DAYS = 14;
export const MAX_VALID_DAYS = 90;

export function requestState(request: RequestFacts, now: Date): RequestState {
  if (request.selectedId !== null) return "chosen";
  if (request.cancelledAt !== null) return "cancelled";
  return now < request.deadline ? "open" : "closed";
}

export function assertDeadline(deadline: Date, now: Date): void {
  const hours = (deadline.getTime() - now.getTime()) / HOUR;
  if (hours < MIN_DEADLINE_HOURS) {
    throw new DeadlineError(
      `Give showrooms at least ${String(MIN_DEADLINE_HOURS)} hours to answer.`,
    );
  }
  if (hours > MAX_DEADLINE_DAYS * 24) {
    throw new DeadlineError(
      `At most ${String(MAX_DEADLINE_DAYS)} days: prices don't stand longer.`,
    );
  }
}

export function assertTakesAnswers(request: RequestFacts, now: Date): void {
  if (requestState(request, now) !== "open") {
    throw new RequestNotOpenError("This request doesn't take prices any more.");
  }
}

/** A price must still stand when the buyer compares them, which is after the deadline. */
export function assertStandsLongEnough(validUntil: IsoDate, deadline: Date, now: Date): void {
  const comparedOn = todayInIndia(deadline);
  if (validUntil < comparedOn) {
    throw new QuotationNotValidError(
      `The price has to stand until the buyer's deadline, ${comparedOn}, or longer.`,
    );
  }
  if (validUntil > todayInIndia(new Date(now.getTime() + MAX_VALID_DAYS * 24 * HOUR))) {
    throw new QuotationNotValidError(`At most ${String(MAX_VALID_DAYS)} days ahead.`);
  }
}

export type Candidate = {
  currentVersion: number | null;
  validUntil: IsoDate | null;
  available: boolean;
};

export function assertSelectable(
  request: RequestFacts,
  { currentVersion, validUntil, available }: Candidate,
  version: number,
  now: Date,
): void {
  if (request.cancelledAt !== null) throw new RequestNotOpenError("You cancelled this request.");
  if (!available) {
    throw new NotSelectableError(
      "showroom_unavailable",
      "This showroom isn't on FairQuote any more. Choose another price.",
    );
  }
  if (currentVersion === null || validUntil === null) {
    throw new NotSelectableError("no_response", "This showroom hasn't given a price yet.");
  }
  if (currentVersion !== version) throw new StaleResponseError();
  if (validUntil < todayInIndia(now)) {
    throw new NotSelectableError(
      "quotation_expired",
      "This price has run out. Choose another, or ask again.",
    );
  }
}
