/** ERRORS: what the price-intelligence feature can raise. */
import { DomainError } from "../../../shared/errors/problem.js";

export class MarketReviewNotFoundError extends DomainError {
  readonly code = "market_review_not_found";
  readonly status = 404;
  constructor() {
    super("No such flagged price.");
  }
}
export class MarketReviewMovedError extends DomainError {
  readonly code = "stale_version";
  readonly status = 409;
  constructor() {
    super("Somebody else has decided on this since. Reload the list.");
  }
}
export class OwnEntryError extends DomainError {
  readonly code = "own_entry";
  readonly status = 403;
  constructor() {
    super("You entered this price yourself. Somebody else has to say that it is right.");
  }
}
