/**
 * ERRORS: what this feature can raise. Each carries the stable `code` clients branch on and the
 * HTTP `status` it answers with, so the status lives next to the rule that raises it rather
 * than in a table in the HTTP layer. The message is for humans.
 */
import { DomainError } from "../../../shared/errors/problem.js";

export abstract class FairPriceError extends DomainError {}

export class VariantNotFoundError extends FairPriceError {
  readonly code = "variant_not_found";
  readonly status = 404;
  constructor(variantId: string) {
    super(`No active car variant with id "${variantId}".`);
  }
}

export class PincodeNotServedError extends FairPriceError {
  readonly code = "pincode_not_served";
  readonly status = 404;
  constructor(pincode: string) {
    super(`We don't cover pincode ${pincode} yet.`);
  }
}

export class StateNotServedError extends FairPriceError {
  readonly code = "state_not_served";
  readonly status = 422;
  constructor(stateCode: string) {
    super(`We don't cover state ${stateCode} yet.`);
  }
}

export class PriceNotAvailableError extends FairPriceError {
  readonly code = "price_not_available";
  readonly status = 404;
  constructor(variantId: string, stateCode: string, asOf: string) {
    super(`No ex-showroom price for "${variantId}" in ${stateCode} on ${asOf}.`);
  }
}

/** A charge every car must pay has no rule for this buyer: our rule data has a gap. */
export class NoApplicableRuleError extends FairPriceError {
  readonly code = "rule_not_available";
  readonly status = 422;
  constructor(component: string, situation: string) {
    super(`We can't price ${component.replaceAll("_", " ")} for ${situation} yet.`);
  }
}

/** Two equally specific, equally prioritised rules both apply: our rule data is wrong. */
export class AmbiguousRuleError extends FairPriceError {
  readonly code = "rule_conflict";
  // our rule data is inconsistent: a bug for us to fix, not the caller
  readonly status = 500;
  constructor(component: string, ruleIds: readonly number[]) {
    super(`Rules ${ruleIds.join(", ")} both apply to ${component.replaceAll("_", " ")}.`);
  }
}

export class InsuranceBandMissingError extends FairPriceError {
  readonly code = "insurance_not_available";
  readonly status = 422;
  constructor(stateCode: string, asOf: string) {
    super(`No insurance market range for ${stateCode} on ${asOf}.`);
  }
}

/** A new price would start on or before the one it replaces. */
export class PriceVersionConflictError extends FairPriceError {
  readonly code = "price_version_conflict";
  readonly status = 409;
}

/** A tax rule or insurance range can't change like that from where it is now. */
export class RuleVersionError extends FairPriceError {
  readonly code = "rule_version_conflict";
  readonly status = 409;
}

/** Two rules would fit the same buyer, and the engine couldn't tell which one to use. */
export class RuleOverlapError extends FairPriceError {
  readonly code = "rule_overlap";
  readonly status = 409;
}
