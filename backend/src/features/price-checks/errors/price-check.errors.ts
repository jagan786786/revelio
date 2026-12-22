/**
 * ERRORS: what the price-checks feature can raise.
 */
import { DomainError } from "../../../shared/errors/problem.js";

export class UnknownCarOrPincodeError extends DomainError {
  readonly code = "unknown_car_or_pincode";
  readonly status = 422;
  constructor() {
    super("We don't price that car, or don't cover that pincode.");
  }
}
