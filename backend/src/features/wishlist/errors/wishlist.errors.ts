import { DomainError } from "../../../shared/errors/problem.js";

export class UnknownCarOrPlaceError extends DomainError {
  readonly code = "unknown_car_or_pincode";
  readonly status = 404;
  constructor() {
    super("We don't know that car or pincode.");
  }
}
