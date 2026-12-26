/** ENGINE (pure): when a time can be put up, booked, changed or finished. */
import {
  BookingChangedError,
  BookingClosedError,
  SlotNotBookableError,
  SlotTimesError,
} from "../errors/test-drive.errors.js";
import type { BookingFacts, SlotFacts } from "../models/test-drive.model.js";

const MINUTE = 60_000;
/** The showroom needs to hear about it before the buyer is at the door. */
export const BOOK_AHEAD_MINUTES = 60;
export const MAX_DAYS_AHEAD = 60;

export function assertSlotTimes(startsAt: readonly Date[], now: Date): void {
  for (const at of startsAt) {
    if (at <= now) throw new SlotTimesError("A time can't be in the past.");
    if (at.getTime() - now.getTime() > MAX_DAYS_AHEAD * 24 * 60 * MINUTE) {
      throw new SlotTimesError(`At most ${String(MAX_DAYS_AHEAD)} days ahead.`);
    }
  }
}

export function assertBookable({ startsAt, bookable }: SlotFacts, now: Date): void {
  if (!bookable || startsAt.getTime() - now.getTime() < BOOK_AHEAD_MINUTES * MINUTE) {
    throw new SlotNotBookableError();
  }
}

function assertCurrent({ status, version }: BookingFacts, expectedVersion: number): void {
  if (version !== expectedVersion) throw new BookingChangedError();
  if (status !== "confirmed") throw new BookingClosedError("This test drive is over or cancelled.");
}

/** Cancelling, by either side, or moving it. */
export function assertChangeable(booking: BookingFacts, expectedVersion: number, now: Date): void {
  assertCurrent(booking, expectedVersion);
  if (booking.startsAt <= now) throw new BookingClosedError("This test drive has already begun.");
}

/** Whether it happened is known only once its time has come. */
export function assertFinishable(booking: BookingFacts, expectedVersion: number, now: Date): void {
  assertCurrent(booking, expectedVersion);
  if (booking.startsAt > now) throw new BookingClosedError("This test drive hasn't begun yet.");
}
