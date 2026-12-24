/**
 * ENGINE (pure): can every kind of buyer be priced? Runs the same rule choice as a real price for
 * each of them, so "covered" here means a price there.
 */
import { basisPoints } from "../../../shared/utils/money.js";
import {
  CHARGE_COMPONENTS,
  OWNER_TYPES,
  PAYMENT_MODES,
  type RuleCheckInput,
} from "../../../shared/domain/pricing.js";
import { FairPriceError } from "../errors/fair-price.errors.js";
import { selectRule } from "./pricing-engine.js";

export function findRuleProblems({ variant, amount, location, rules, asOf }: RuleCheckInput) {
  const problems = new Set<string>();
  for (const ownerType of OWNER_TYPES) {
    for (const paymentMode of PAYMENT_MODES) {
      const input = {
        variant,
        location: { ...location, pincode: "", locality: "", rtoName: "", district: "" },
        ownerType,
        paymentMode,
        asOf,
        exShowroom: { amount, source: "", validFrom: asOf },
        rules,
        insurance: { low: basisPoints(0), high: basisPoints(0), source: "" },
      };
      for (const component of CHARGE_COMPONENTS) {
        try {
          selectRule(component, input);
        } catch (error) {
          if (!(error instanceof FairPriceError)) throw error;
          problems.add(error.message);
        }
      }
    }
  }
  return [...problems];
}
