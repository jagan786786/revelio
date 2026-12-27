/** ERRORS: what the purchase-reports feature can raise. */
import { DomainError } from "../../../shared/errors/problem.js";

export class PurchaseReportNotFoundError extends DomainError {
  readonly code = "purchase_report_not_found";
  readonly status = 404;
  constructor() {
    super("No such purchase.");
  }
}
export class UnknownQuoteError extends DomainError {
  readonly code = "unknown_quote";
  readonly status = 404;
  constructor() {
    super("We couldn't find that quote, or that showroom doesn't sell this car. Choose again.");
  }
}
export class AlreadyReportedError extends DomainError {
  readonly code = "already_reported";
  readonly status = 409;
  constructor() {
    super("You already told us about this purchase. Take that one back to send it again.");
  }
}
export class PurchaseReportMovedError extends DomainError {
  readonly code = "stale_version";
  readonly status = 409;
  constructor() {
    super("This purchase has changed since: decided on, or taken back. Reload the list.");
  }
}
export class InvoiceCountedError extends DomainError {
  readonly code = "invoice_counted";
  readonly status = 409;
  constructor() {
    super("This invoice of this showroom counts already, on another purchase. Reject this one.");
  }
}
export class OwnPurchaseError extends DomainError {
  readonly code = "own_entry";
  readonly status = 403;
  constructor() {
    super("This is your own purchase. Somebody else has to approve it.");
  }
}
export class FutureDateError extends DomainError {
  readonly code = "future_date";
  readonly status = 422;
  constructor() {
    super("The dates can't be in the future.");
  }
}
