/** Road tax by price slab, one column for each kind of buyer. */
import { formatLakhs } from "@/lib/format";
import {
  OWNER_TYPES,
  telanganaRules,
  type OwnerType,
  type RuleInForce,
} from "@/services/fairquote";

export type RoadTaxRow = { price: string; rates: Record<OwnerType, string> };

const slabName = (min: number, max: number | null) => {
  if (max === null) return min === 0 ? "Any price" : `${formatLakhs(min)} and above`;
  return min === 0 ? `Below ${formatLakhs(max)}` : `${formatLakhs(min)} to ${formatLakhs(max)}`;
};

/** An ordinary slab: a share of the price that depends on nothing but the price and buyer. */
function isSlab({ component, conditions, charge, isException }: RuleInForce): boolean {
  const { fuels, paymentMode } = conditions;
  return (
    component === "road_tax" &&
    charge.kind === "percent" &&
    !isException &&
    fuels === null &&
    paymentMode === null
  );
}

/**
 * The live rules as a table, plus every rule that doesn't fit one (waivers, fixed amounts, loan
 * only), to be listed in words. Nothing is dropped, and the order they arrive in doesn't matter.
 */
export function roadTaxTable(rules: readonly RuleInForce[]) {
  const slabs = new Map<string, RoadTaxRow & { min: number; max: number }>();
  const others: RuleInForce[] = [];
  for (const rule of rules) {
    const { priceMinRupees: min, priceMaxRupees: max, ownerType } = rule.conditions;
    if (!isSlab(rule) || rule.charge.kind !== "percent") {
      others.push(rule);
      continue;
    }
    // Both ends: a rule for part of a slab is a row of its own.
    const key = `${String(min)}-${String(max)}`;
    const row = slabs.get(key) ?? {
      price: slabName(min, max),
      min,
      max: max ?? Infinity,
      rates: { individual: "–", individual_additional: "–", company: "–" },
    };
    for (const buyer of OWNER_TYPES) {
      if (ownerType === null || ownerType === buyer) {
        row.rates[buyer] = `${String(rule.charge.percent)}%`;
      }
    }
    slabs.set(key, row);
  }
  const rows: RoadTaxRow[] = [...slabs.values()]
    .sort((a, b) => a.min - b.min || a.max - b.max)
    .map(({ price, rates }) => ({ price, rates }));
  return { rows, others: others.sort((a, b) => a.id - b.id) };
}

const percent = (rate: number) => `${String(Number((rate * 100).toFixed(2)))}%`;

/** The demo's rules, when there is no API to ask. */
export const demoRoadTaxRows = (): RoadTaxRow[] =>
  telanganaRules.roadTaxSlabs.map(({ label, rates }) => ({
    price: label,
    rates: {
      individual: percent(rates.individual),
      individual_additional: percent(rates.individual_additional),
      company: percent(rates.company),
    },
  }));
