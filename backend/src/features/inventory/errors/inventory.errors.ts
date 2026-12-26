import { DomainError } from "../../../shared/errors/problem.js";

export class CarNotSoldHereError extends DomainError {
  readonly code = "variant_not_sold_here";
  readonly status = 422;
  constructor() {
    super("This branch doesn't sell that car.");
  }
}

export class StaleStockError extends DomainError {
  readonly code = "stale_version";
  readonly status = 409;
  constructor() {
    super("Somebody else counted this car meanwhile. Look at their number, then save again.");
  }
}
