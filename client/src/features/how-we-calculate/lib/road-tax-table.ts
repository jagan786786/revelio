/** Road tax by price slab as two columns: a first car, and a second car or a company's. */
import { formatLakhs } from "@/lib/format";
import { telanganaRules, type RuleInForce } from "@/services/fairquote";

export type RoadTaxRow = { price: string; first: string; other: string };

const slabName = (min: number, max: number | null) => {
  if (max === null) return min === 0 ? "Any price" : `${formatLakhs(min)} and above`;
  return min === 0 ? `Below ${formatLakhs(max)}` : `${formatLakhs(min)} to ${formatLakhs(max)}`;
};

/** From the live rules. Rules for some fuels only (a waiver) are listed apart, in words. */
export function roadTaxRows(rules: readonly RuleInForce[]): RoadTaxRow[] {
  const slabs = new Map<number, RoadTaxRow>();
  for (const { component, conditions, charge } of rules) {
    if (component !== "road_tax" || conditions.fuels || charge.kind !== "percent") continue;
    const { priceMinRupees: min, priceMaxRupees: max, ownerType } = conditions;
    const row = slabs.get(min) ?? { price: slabName(min, max), first: "–", other: "–" };
    const rate = `${String(charge.percent)}%`;
    if (ownerType === null || ownerType === "individual") row.first = rate;
    if (ownerType !== "individual") row.other = rate;
    slabs.set(min, row);
  }
  return [...slabs].sort(([a], [b]) => a - b).map(([, row]) => row);
}

const percent = (rate: number) => `${String(Number((rate * 100).toFixed(2)))}%`;

/** The demo's rules, when there is no API to ask. */
export const demoRoadTaxRows = (): RoadTaxRow[] =>
  telanganaRules.roadTaxSlabs.map((slab) => ({
    price: slab.label,
    first: percent(slab.rate),
    other: percent(slab.otherRate),
  }));
