import { DomainError } from "../../../shared/errors/problem.js";

export class LeadNotFoundError extends DomainError {
  readonly code = "lead_not_found";
  readonly status = 404;
  constructor() {
    super("No such enquiry at your branch.");
  }
}

/** Finished: nobody has a reason to call them about it any more. */
export class LeadClosedError extends DomainError {
  readonly code = "lead_closed";
  readonly status = 409;
  constructor() {
    super("This enquiry is closed.");
  }
}
