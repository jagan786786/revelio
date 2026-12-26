/**
 * ERRORS: what the enquiries feature can raise.
 */
import { DomainError } from "../../../shared/errors/problem.js";

export class EnquiryShowroomNotFoundError extends DomainError {
  readonly code = "showroom_not_found";
  readonly status = 404;
  constructor(showroomId: string) {
    super(`No active showroom with id "${showroomId}".`);
  }
}

/** The same Idempotency-Key was used before for a different enquiry. */
export class IdempotencyKeyReusedError extends DomainError {
  readonly code = "idempotency_key_reused";
  readonly status = 422;
  constructor() {
    super("This Idempotency-Key was already used for a different enquiry. Use a new key.");
  }
}

export class OfferNotForThisEnquiryError extends DomainError {
  readonly code = "offer_mismatch";
  readonly status = 422;
  constructor() {
    super("That offer isn't this showroom's offer for this car.");
  }
}

export class EnquiryNotFoundError extends DomainError {
  readonly code = "enquiry_not_found";
  readonly status = 404;
  constructor(enquiryId: string) {
    super(`No enquiry with id "${enquiryId}".`);
  }
}

/** Staff may not send this enquiry to its showroom on WhatsApp, as things are now. */
export class EnquiryNotForWhatsAppError extends DomainError {
  readonly status = 409;
  constructor(
    readonly code: "no_consent" | "not_waiting" | "whatsapp_not_confirmed",
    message: string,
  ) {
    super(message);
  }
}

/** The move isn't allowed from where the enquiry is now (maybe another admin moved it). */
export class EnquiryStatusNotAllowedError extends DomainError {
  readonly code = "status_not_allowed";
  readonly status = 409;
  constructor(current: string, to: string) {
    super(`This enquiry is "${current}" now, so it can't be marked "${to}". Reload the inbox.`);
  }
}

/** There is no sale to confirm: the showroom hasn't said that they bought the car. */
export class SaleNotReportedError extends DomainError {
  readonly code = "sale_not_reported";
  readonly status = 409;
  constructor() {
    super("The showroom hasn't told us about a sale, so there is nothing to confirm yet.");
  }
}
