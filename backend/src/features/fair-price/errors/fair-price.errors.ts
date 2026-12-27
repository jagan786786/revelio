/**
 * ERRORS: what this feature can raise. Each carries the stable `code` clients branch on and the
 * HTTP `status` it answers with, so the status lives next to the rule that raises it rather
 * than in a table in the HTTP layer. The message is for humans.
 */
import { FairPriceError } from "../../../shared/domain/pricing.errors.js";
export {
  FairPriceError,
  InsuranceBandMissingError,
  VariantNotFoundError,
} from "../../../shared/domain/pricing.errors.js";

export class PincodeNotServedError extends FairPriceError {
  readonly code = "pincode_not_served";
  readonly status = 404;
  constructor(pincode: string) {
    super(`We don't cover pincode ${pincode} yet.`);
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

export class RtoNotKnownError extends FairPriceError {
  readonly code = "rto_not_known";
  readonly status = 422;
  constructor(pincode: string) {
    super(
      `We don't know yet which RTO registers cars in ${pincode}, and it decides the price there.`,
    );
  }
}
