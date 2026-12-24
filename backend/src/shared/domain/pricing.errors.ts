import { DomainError } from "../errors/problem.js";

export abstract class FairPriceError extends DomainError {}

export class VariantNotFoundError extends FairPriceError {
  readonly code = "variant_not_found";
  readonly status = 404;
  constructor(variantId: string) {
    super(`No active car variant with id "${variantId}".`);
  }
}

export class InsuranceBandMissingError extends FairPriceError {
  readonly code = "insurance_not_available";
  readonly status = 422;
  constructor(stateCode: string, asOf: string) {
    super(`No insurance market range for ${stateCode} on ${asOf}.`);
  }
}

/** A tax rule or insurance range can't change like that from where it is now. */
export class RuleVersionError extends FairPriceError {
  readonly code = "rule_version_conflict";
  readonly status = 409;
}

/** Publishing this would show buyers a car our tax rules can't price for all of them. */
export class RulesIncompleteError extends FairPriceError {
  readonly code = "rules_incomplete";
  readonly status = 422;
}
