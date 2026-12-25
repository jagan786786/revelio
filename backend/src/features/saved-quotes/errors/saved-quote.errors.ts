/** ERRORS: what the saved-quotes feature can raise. */
import { DomainError } from "../../../shared/errors/problem.js";

/** Also for somebody else's: we don't say that it exists. */
export class SavedQuoteNotFoundError extends DomainError {
  readonly code = "saved_quote_not_found";
  readonly status = 404;
  constructor() {
    super("No such saved quote.");
  }
}

export class StaleQuoteError extends DomainError {
  readonly code = "stale_version";
  readonly status = 409;
  constructor(readonly currentVersion: number) {
    super(
      `This quote is at version ${String(currentVersion)} now, changed on another page or device. Reload it first.`,
    );
  }
}

export class DifferentCarError extends DomainError {
  readonly code = "different_car";
  readonly status = 422;
  constructor() {
    super("A saved quote stays with its car. Save a quote for another car as a new one.");
  }
}

export class UnknownShowroomError extends DomainError {
  readonly code = "showroom_not_found";
  readonly status = 404;
  constructor() {
    super("No such showroom.");
  }
}

export class DiscountTooLargeError extends DomainError {
  readonly code = "discount_too_large";
  readonly status = 422;
  constructor() {
    super("The discounts are more than the whole quote. Check the amounts.");
  }
}

export class QuoteDateError extends DomainError {
  readonly code = "quote_date_in_future";
  readonly status = 422;
  constructor() {
    super("The date of the quote can't be in the future.");
  }
}
