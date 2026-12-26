/** ERRORS: what the test-drives feature can raise. */
import { DomainError } from "../../../shared/errors/problem.js";

export class TestDriveNotFoundError extends DomainError {
  readonly code = "test_drive_not_found";
  readonly status = 404;
  constructor(what = "test drive") {
    super(`No such ${what}.`);
  }
}

/** Somebody else took it first. A booking that was to be moved stays where it was. */
export class SlotTakenError extends DomainError {
  readonly code = "slot_taken";
  readonly status = 409;
  constructor() {
    super("Somebody else just took this time. Choose another one.");
  }
}

export class SlotNotBookableError extends DomainError {
  readonly code = "slot_not_available";
  readonly status = 409;
  constructor() {
    super("This time can't be booked any more. Choose another one.");
  }
}

export class BookingChangedError extends DomainError {
  readonly code = "booking_changed";
  readonly status = 409;
  constructor() {
    super("This booking changed since you opened it. Reload the page and look again.");
  }
}

export class BookingClosedError extends DomainError {
  readonly code = "booking_closed";
  readonly status = 409;
}

export class TooManyBookingsError extends DomainError {
  readonly code = "too_many_bookings";
  readonly status = 409;
  constructor(max: number) {
    super(`You can have ${String(max)} test drives ahead of you. Cancel one first.`);
  }
}

export class SlotTimesError extends DomainError {
  readonly code = "slot_times_not_valid";
  readonly status = 422;
}

export class SlotOverlapError extends DomainError {
  readonly code = "slot_overlap";
  readonly status = 409;
  constructor() {
    super("This car already has a time that overlaps. Nothing was added.");
  }
}

export class SlotBookedError extends DomainError {
  readonly code = "slot_booked";
  readonly status = 409;
  constructor() {
    super("A buyer has booked this. Cancel their test drive first, with a reason for them.");
  }
}

export class CarNotSoldHereError extends DomainError {
  readonly code = "variant_not_sold_here";
  readonly status = 422;
  constructor() {
    super("This branch doesn't sell that car.");
  }
}
