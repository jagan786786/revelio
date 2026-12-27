/**
 * ENGINE (pure domain logic): the fair-price rule engine. Pure: same input, same output, no I/O, no clock. Everything
 * it needs (price, rules, insurance band, date) is passed in, which is why it can be tested
 * exhaustively without a database.
 *
 * How a charge is chosen, per component:
 *   1. keep rules valid on `asOf` whose conditions match this car and buyer
 *   2. keep the ones from the most specific jurisdiction (RTO > state > country)
 *   3. keep the highest priority (lets a time-boxed waiver override the normal slab)
 *   4. exactly one must remain; two is a data error, not something to guess about
 */
import {
  formatPaise,
  formatRate,
  percentOf,
  roundToRupee,
  sum,
  type Paise,
} from "../../../shared/utils/money.js";
import {
  CHARGE_COMPONENTS,
  JURISDICTION_SPECIFICITY,
  REQUIRED_COMPONENTS,
  type ChargeComponent,
  type FairPrice,
  type IsoDate,
  type Location,
  type OwnerType,
  type PriceLine,
  type TaxRule,
} from "../models/fair-price.model.js";
import {
  AmbiguousRuleError,
  NoApplicableRuleError,
  RtoNotKnownError,
} from "../errors/fair-price.errors.js";
import type { PricingInput as EngineInput } from "../../../shared/domain/pricing.js";
export type { EngineInput };

export const COMPONENT_LABELS: Record<ChargeComponent | "ex_showroom", string> = {
  ex_showroom: "Ex-showroom price",
  road_tax: "Road tax (lifetime)",
  road_safety_cess: "Road safety cess",
  registration: "Registration fee",
  hsrp: "High-security number plate",
  smart_card: "RC smart card",
  tcs: "TCS (tax collected at source)",
  hypothecation: "Hypothecation (loan) endorsement",
};

export function calculateFairPrice(input: EngineInput): FairPrice {
  const exShowroom = input.exShowroom.amount;

  const fixedLines: PriceLine[] = [
    {
      component: "ex_showroom",
      label: COMPONENT_LABELS.ex_showroom,
      amount: exShowroom,
      basis: `${input.variant.brand} price list, ${input.location.stateName}`,
      source: input.exShowroom.source,
      ruleId: null,
    },
  ];

  for (const component of CHARGE_COMPONENTS) {
    const rule = selectRule(component, input);
    if (rule === null) continue;
    fixedLines.push(toPriceLine(rule, exShowroom));
  }

  const fixedTotal = sum(fixedLines.map((line) => line.amount));
  const insuranceLow = roundToRupee(percentOf(exShowroom, input.insurance.low));
  const insuranceHigh = roundToRupee(percentOf(exShowroom, input.insurance.high));

  return {
    variant: input.variant,
    location: input.location,
    asOf: input.asOf,
    ownerType: input.ownerType,
    paymentMode: input.paymentMode,
    fixedLines,
    fixedTotal,
    insurance: { low: insuranceLow, high: insuranceHigh, source: input.insurance.source },
    onRoad: { low: sum([fixedTotal, insuranceLow]), high: sum([fixedTotal, insuranceHigh]) },
  };
}

/** The single rule that decides `component`, or `null` when the charge doesn't apply. */
export function selectRule(component: ChargeComponent, input: EngineInput): TaxRule | null {
  const candidates = input.rules.filter(
    (rule) => rule.component === component && appliesTo(rule, input),
  );

  if (candidates.length === 0) {
    if (REQUIRED_COMPONENTS.has(component)) {
      throw new NoApplicableRuleError(component, describeBuyer(input));
    }
    return null;
  }

  const mostSpecific = keepMax(
    candidates,
    (rule) => JURISDICTION_SPECIFICITY[rule.jurisdiction.level],
  );
  const winners = keepMax(mostSpecific, (rule) => rule.priority);
  const [winner, ...others] = winners;
  if (winner === undefined) return null;
  if (others.length > 0) {
    throw new AmbiguousRuleError(
      component,
      winners.map((rule) => rule.id),
    );
  }
  return winner;
}

export function appliesTo(rule: TaxRule, input: EngineInput): boolean {
  const { conditions } = rule;
  const price = input.exShowroom.amount;
  return (
    isValidOn(rule, input.asOf) &&
    price >= conditions.priceMin &&
    (conditions.priceMax === null || price < conditions.priceMax) &&
    (conditions.fuels === null || conditions.fuels.includes(input.variant.fuel)) &&
    (conditions.ownerType === null || conditions.ownerType === input.ownerType) &&
    (conditions.paymentMode === null || conditions.paymentMode === input.paymentMode) &&
    coversJurisdiction(rule, input.location)
  );
}

function isValidOn(rule: TaxRule, date: IsoDate): boolean {
  // ISO dates compare correctly as strings.
  return rule.validFrom <= date && (rule.validTo === null || date < rule.validTo);
}

function coversJurisdiction(rule: TaxRule, location: Location): boolean {
  switch (rule.jurisdiction.level) {
    case "country":
      return rule.jurisdiction.code === "IN";
    case "state":
      return rule.jurisdiction.code === location.stateCode;
    case "rto":
      // This RTO charges something of its own, and we don't know whether it is the buyer's.
      if (
        location.rtoCode === null &&
        rule.jurisdiction.code.startsWith(`${location.stateCode}-`)
      ) {
        throw new RtoNotKnownError(location.pincode);
      }
      return rule.jurisdiction.code === location.rtoCode;
  }
}

function toPriceLine(rule: TaxRule, exShowroom: Paise): PriceLine {
  const { charge } = rule;
  const amount =
    charge.kind === "percent" ? roundToRupee(percentOf(exShowroom, charge.rate)) : charge.amount;

  let basis: string;
  if (amount === 0) {
    basis = rule.notes ?? "Waived";
  } else if (charge.kind === "percent") {
    basis = `${formatRate(charge.rate)} of ex-showroom ${formatPaise(exShowroom)}`;
  } else {
    basis = "Fixed fee";
  }

  return {
    component: rule.component,
    label: COMPONENT_LABELS[rule.component],
    amount,
    basis,
    source: rule.sourceReference,
    ruleId: rule.id,
  };
}

function keepMax<T>(items: readonly T[], score: (item: T) => number): T[] {
  const best = Math.max(...items.map(score));
  return items.filter((item) => score(item) === best);
}

function describeBuyer(input: EngineInput): string {
  return `a ${input.variant.fuel} car bought ${BOUGHT_AS[input.ownerType]} in ${input.location.stateName}`;
}

const BOUGHT_AS: Record<OwnerType, string> = {
  individual: "as a first car",
  individual_additional: "as a second car",
  company: "by a company",
};
