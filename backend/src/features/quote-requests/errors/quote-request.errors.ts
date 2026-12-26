/** ERRORS: what the quote-requests feature can raise. */
import { DomainError } from "../../../shared/errors/problem.js";

/** Also for somebody else's: we don't say that it exists. */
export class QuoteRequestNotFoundError extends DomainError {
  readonly code = "quote_request_not_found";
  readonly status = 404;
  constructor() {
    super("No such request.");
  }
}

export class DeadlineError extends DomainError {
  readonly code = "deadline_out_of_range";
  readonly status = 422;
}

export class BranchNotEligibleError extends DomainError {
  readonly code = "branch_not_eligible";
  readonly status = 422;
  constructor() {
    super("One of these showrooms can't be asked about this car any more. Choose again.");
  }
}

export class TooManyRequestsOpenError extends DomainError {
  readonly code = "too_many_open_requests";
  readonly status = 409;
  constructor(max: number) {
    super(
      `You can have ${String(max)} open requests at a time. Cancel one, or wait for its deadline.`,
    );
  }
}

/** The request doesn't take answers, or can't be cancelled, as it is now. */
export class RequestNotOpenError extends DomainError {
  readonly code = "request_not_open";
  readonly status = 409;
}

export class StaleResponseError extends DomainError {
  readonly code = "stale_version";
  readonly status = 409;
  constructor() {
    super("The quotation changed since you opened it. Look at the latest one first.");
  }
}

export class QuotationNotValidError extends DomainError {
  readonly code = "quotation_not_valid";
  readonly status = 422;
}

/** This showroom's price can't be chosen now. */
export class NotSelectableError extends DomainError {
  readonly status = 409;
  constructor(
    readonly code: "already_chosen" | "quotation_expired" | "showroom_unavailable" | "no_response",
    message: string,
  ) {
    super(message);
  }
}
