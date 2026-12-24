import { describe, expect, it } from "vitest";

import type { RuleInForce } from "@/services/fairquote";
import { demoRoadTaxRows, roadTaxTable } from "@/features/how-we-calculate/lib/road-tax-table";

let nextId = 1;
const rule = (
  conditions: Partial<RuleInForce["conditions"]>,
  charge: RuleInForce["charge"],
  isException = false,
): RuleInForce => ({
  id: nextId++,
  jurisdiction: { level: "state", code: "TG" },
  component: "road_tax",
  charge,
  validFrom: "2026-01-01",
  validUntil: null,
  sourceReference: "",
  isException,
  conditions: {
    priceMinRupees: 0,
    priceMaxRupees: null,
    fuels: null,
    ownerType: null,
    paymentMode: null,
    ...conditions,
  },
});
const percent = (value: number) => ({ kind: "percent" as const, percent: value });

describe("roadTaxTable", () => {
  const top = { priceMinRupees: 5_000_000 };
  const rules = [
    rule({ ...top, ownerType: "individual" }, percent(21)),
    rule({ ...top, ownerType: "individual_additional" }, percent(23)),
    rule({ ...top, ownerType: "company" }, percent(25)),
    rule({ priceMaxRupees: 5_000_000 }, percent(14)),
  ];

  it("keeps a second car's rate apart from a company's, in whatever order rules arrive", () => {
    const expected = [
      {
        price: "Below ₹50 L",
        rates: { individual: "14%", individual_additional: "14%", company: "14%" },
      },
      {
        price: "₹50 L and above",
        rates: { individual: "21%", individual_additional: "23%", company: "25%" },
      },
    ];
    expect(roadTaxTable(rules).rows).toEqual(expected);
    expect(roadTaxTable([...rules].reverse()).rows).toEqual(expected);
  });

  it("lists what a table can't show instead of dropping it", () => {
    const waiver = rule({}, { kind: "fixed", rupees: 0 }, true);
    const loanOnly = rule({ paymentMode: "loan" }, percent(12), true);
    const electric = rule({ fuels: ["electric"] }, percent(0), true);
    const table = roadTaxTable([electric, ...rules, loanOnly, waiver]);
    expect(table.rows).toHaveLength(2);
    expect(table.others).toEqual([waiver, loanOnly, electric]);
  });

  it("has the order's top rates in the demo", () => {
    expect(demoRoadTaxRows().at(-1)).toEqual({
      price: "₹50 lakh and above",
      rates: { individual: "21%", individual_additional: "23%", company: "25%" },
    });
  });
});
