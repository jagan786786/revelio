import { FairPriceError } from "../../../shared/domain/pricing.errors.js";
export { VariantNotFoundError } from "../../../shared/domain/pricing.errors.js";

export class StateNotServedError extends FairPriceError {
  readonly code = "state_not_served";
  readonly status = 422;
  constructor(stateCode: string) {
    super(`We don't cover state ${stateCode} yet.`);
  }
}

/** A new price would start on or before the one it replaces. */
export class PriceVersionConflictError extends FairPriceError {
  readonly code = "price_version_conflict";
  readonly status = 409;
}
