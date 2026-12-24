import { FairPriceError } from "../../../shared/domain/pricing.errors.js";

/** Two rules would fit the same buyer, and the engine couldn't tell which one to use. */
export class RuleOverlapError extends FairPriceError {
  readonly code = "rule_overlap";
  readonly status = 409;
}

/** Without this rule some buyers of a car on sale would get an error instead of a price. */
export class RuleGapError extends FairPriceError {
  readonly code = "rule_gap";
  readonly status = 409;
}
