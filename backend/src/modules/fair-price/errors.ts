/**
 * Errors the fair-price module can raise. Each has a stable `code` the HTTP layer maps to a
 * status and clients can branch on; the message is for humans.
 */
export abstract class FairPriceError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class VariantNotFoundError extends FairPriceError {
  readonly code = "variant_not_found";
  constructor(variantId: string) {
    super(`No active car variant with id "${variantId}".`);
  }
}

export class PincodeNotServedError extends FairPriceError {
  readonly code = "pincode_not_served";
  constructor(pincode: string) {
    super(`We don't cover pincode ${pincode} yet.`);
  }
}

export class StateNotServedError extends FairPriceError {
  readonly code = "state_not_served";
  constructor(stateCode: string) {
    super(`We don't cover state ${stateCode} yet.`);
  }
}

export class PriceNotAvailableError extends FairPriceError {
  readonly code = "price_not_available";
  constructor(variantId: string, stateCode: string, asOf: string) {
    super(`No ex-showroom price for "${variantId}" in ${stateCode} on ${asOf}.`);
  }
}

/** A charge every car must pay has no rule for this buyer: our rule data has a gap. */
export class NoApplicableRuleError extends FairPriceError {
  readonly code = "rule_not_available";
  constructor(component: string, situation: string) {
    super(`We can't price ${component.replaceAll("_", " ")} for ${situation} yet.`);
  }
}

/** Two equally specific, equally prioritised rules both apply: our rule data is wrong. */
export class AmbiguousRuleError extends FairPriceError {
  readonly code = "rule_conflict";
  constructor(component: string, ruleIds: readonly number[]) {
    super(`Rules ${ruleIds.join(", ")} both apply to ${component.replaceAll("_", " ")}.`);
  }
}

export class InsuranceBandMissingError extends FairPriceError {
  readonly code = "insurance_not_available";
  constructor(stateCode: string, asOf: string) {
    super(`No insurance market range for ${stateCode} on ${asOf}.`);
  }
}

/** A new price would start on or before the one it replaces. */
export class PriceVersionConflictError extends FairPriceError {
  readonly code = "price_version_conflict";
}
