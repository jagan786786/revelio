import { toRupees } from "../http/money";
import type { RuleCharge, RuleInForce, RulesInForce } from "./pricing.types";
export type ApiCharge = { rateBps: number } | { amountPaise: number };
export type ApiRuleOf<T extends RuleInForce> = Omit<T, "charge" | "conditions"> & {
  charge: ApiCharge;
  conditions: Omit<RuleInForce["conditions"], "priceMinRupees" | "priceMaxRupees"> & {
    priceMinPaise: number;
    priceMaxPaise: number | null;
  };
};
export type ApiRulesInForce = {
  rules: ApiRuleOf<RuleInForce>[];
  insurance: { lowBps: number; highBps: number; source: string } | null;
};
const toCharge = (charge: ApiCharge): RuleCharge =>
  "rateBps" in charge
    ? { kind: "percent", percent: charge.rateBps / 100 }
    : { kind: "fixed", rupees: toRupees(charge.amountPaise) };
export function toRule<T extends RuleInForce>({ charge, conditions, ...rule }: ApiRuleOf<T>) {
  const { priceMinPaise, priceMaxPaise, ...rest } = conditions;
  return {
    ...rule,
    charge: toCharge(charge),
    conditions: {
      ...rest,
      priceMinRupees: toRupees(priceMinPaise),
      priceMaxRupees: priceMaxPaise === null ? null : toRupees(priceMaxPaise),
    },
  };
}

/** GET /v1/tax-rules: what today's prices are worked out from. */
export const toRulesInForce = ({ rules, insurance }: ApiRulesInForce): RulesInForce => ({
  rules: rules.map((rule) => toRule<RuleInForce>(rule)),
  insurance: insurance && {
    lowPercent: insurance.lowBps / 100,
    highPercent: insurance.highBps / 100,
    source: insurance.source,
  },
});
