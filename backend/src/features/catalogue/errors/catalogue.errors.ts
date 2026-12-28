/**
 * ERRORS: what the catalogue feature can raise.
 */
import { DomainError } from "../../../shared/errors/problem.js";

export class ShowroomExistsError extends DomainError {
  readonly code = "showroom_exists";
  readonly status = 409;
  constructor(id: string) {
    super(`A showroom with id "${id}" already exists.`);
  }
}

export class CatalogueShowroomNotFoundError extends DomainError {
  readonly code = "showroom_not_found";
  readonly status = 404;
  constructor(id: string) {
    super(`No showroom with id "${id}".`);
  }
}

export class UnknownPincodeError extends DomainError {
  readonly code = "unknown_pincode";
  readonly status = 422;
  constructor(pincode: string) {
    super(`We don't cover pincode ${pincode} yet.`);
  }
}

/** The pincode has no known centre, so the showroom's map position must be given. */
export class LocationRequiredError extends DomainError {
  readonly code = "location_required";
  readonly status = 422;
  constructor(pincode: string) {
    super(`Pincode ${pincode} has no map position on file; give latitude and longitude.`);
  }
}

export class VariantExistsError extends DomainError {
  readonly code = "variant_exists";
  readonly status = 409;
  constructor(id: string) {
    super(
      `A car with id "${id}", or the same brand, model, name, fuel and gearbox, already exists.`,
    );
  }
}

export class CarNotFoundError extends DomainError {
  readonly code = "variant_not_found";
  readonly status = 404;
  constructor(id: string) {
    super(`No car with id "${id}".`);
  }
}

export class ShowroomChangedError extends DomainError {
  readonly code = "showroom_changed";
  readonly status = 409;
  constructor() {
    super("Someone else saved this showroom while you were editing. Reload it and try again.");
  }
}

export class PincodeExistsError extends DomainError {
  readonly code = "pincode_exists";
  readonly status = 409;
  constructor(pincode: string) {
    super(`We already cover pincode ${pincode}.`);
  }
}

export class AreaNotFoundError extends DomainError {
  readonly code = "pincode_not_found";
  readonly status = 404;
  constructor(pincode: string) {
    super(`We don't cover pincode ${pincode} yet. Add it first.`);
  }
}

export class RtoExistsError extends DomainError {
  readonly code = "rto_exists";
  readonly status = 409;
  constructor(code: string) {
    super(`RTO ${code} already exists.`);
  }
}

export class UnknownRtoError extends DomainError {
  readonly code = "unknown_rto";
  readonly status = 422;
  constructor(code: string) {
    super(`No RTO "${code}". Add the RTO first.`);
  }
}

export class UnknownStateError extends DomainError {
  readonly code = "unknown_state";
  readonly status = 422;
  constructor(code: string) {
    super(`We don't cover state ${code} yet. Add it on the Tax and insurance page first.`);
  }
}

/** A showroom's email address or WhatsApp number can't be checked, or the code isn't right. */
export class ContactCheckError extends DomainError {
  readonly status = 409;
  constructor(
    readonly code:
      | "no_address"
      | "email_refused"
      | "own_entry"
      | "unknown_author"
      | "contact_changed"
      | "wrong_code"
      | "no_code",
    message: string,
  ) {
    super(message);
  }
}

export class RtoInOtherStateError extends DomainError {
  readonly code = "rto_in_other_state";
  readonly status = 422;
  constructor(pincode: string, rtoCode: string) {
    super(`Pincode ${pincode} isn't in the state of RTO ${rtoCode}.`);
  }
}

export class PlaceNotFoundError extends DomainError {
  readonly code = "pincode_not_served";
  readonly status = 404;
  constructor(pincode: string) {
    super(`We don't know pincode ${pincode} yet.`);
  }
}

export class PhotoRefusedError extends DomainError {
  readonly code = "photo_refused";
  readonly status = 422;
}

export class NoPhotoError extends DomainError {
  readonly code = "photo_not_found";
  readonly status = 404;
  constructor() {
    super("There is no such photo.");
  }
}
