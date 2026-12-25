/** ERRORS: what the price-reports feature can raise. */
import { DomainError } from "../../../shared/errors/problem.js";

export class PriceReportNotFoundError extends DomainError {
  readonly code = "price_report_not_found";
  readonly status = 404;
  constructor() {
    super("No such report.");
  }
}

export class UnknownSubjectError extends DomainError {
  readonly code = "unknown_subject";
  readonly status = 404;
  constructor() {
    super("We don't know that car, pincode or quote. Reload the page and report it from there.");
  }
}

export class ReportMovedError extends DomainError {
  readonly code = "stale_version";
  readonly status = 409;
  constructor() {
    super("Somebody else has changed this report since. Reload the list.");
  }
}
