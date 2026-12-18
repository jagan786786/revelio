/**
 * ERRORS: what the showrooms feature can raise, each with its stable code and HTTP status.
 */
import { DomainError } from "../../../shared/errors/problem.js";

export class ShowroomNotFoundError extends DomainError {
  readonly code = "showroom_not_found";
  readonly status = 404;
  constructor(showroomId: string) {
    super(`No active showroom with id "${showroomId}".`);
  }
}

export class PincodeNotLocatedError extends DomainError {
  readonly code = "pincode_not_located";
  readonly status = 422;
  constructor(pincode: string) {
    super(`We can't place pincode ${pincode} on the map yet, so we can't find showrooms near it.`);
  }
}

export class VariantNotSoldHereError extends DomainError {
  readonly code = "variant_not_sold_here";
  readonly status = 422;
  constructor(showroomId: string, variantId: string) {
    super(`Showroom "${showroomId}" doesn't sell "${variantId}" (a different brand).`);
  }
}

export class OfferVersionConflictError extends DomainError {
  readonly code = "offer_version_conflict";
  readonly status = 409;
}
