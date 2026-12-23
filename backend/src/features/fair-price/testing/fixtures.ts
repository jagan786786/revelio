/**
 * Test fixtures shaped like the Telangana reference rules in migrations/0003 and 0013, so unit tests
 * exercise the same situations the real data produces.
 */
import { basisPoints, paise, rupees } from "../../../shared/utils/money.js";
import type {
  ExShowroomPrice,
  InsuranceBand,
  Location,
  TaxRule,
  Variant,
} from "../models/fair-price.model.js";
import type { EngineInput } from "../engine/pricing-engine.js";

export const thar: Variant = {
  id: "thar-lx-4wd-at",
  brand: "Mahindra",
  model: "Thar",
  name: "LX 4WD AT",
  fuel: "diesel",
  transmission: "automatic",
};

export const nexonEv: Variant = {
  id: "nexon-ev-creative-45",
  brand: "Tata",
  model: "Nexon EV",
  name: "Creative 45",
  fuel: "electric",
  transmission: "automatic",
};

export const kondapur: Location = {
  pincode: "500084",
  locality: "Kondapur",
  rtoCode: "TG-07",
  rtoName: "Ranga Reddy (Kondapur)",
  district: "Ranga Reddy",
  stateCode: "TG",
  stateName: "Telangana",
};

let nextRuleId = 1;

export function rule(overrides: Partial<TaxRule> & Pick<TaxRule, "component" | "charge">): TaxRule {
  return {
    id: nextRuleId++,
    jurisdiction: { level: "state", code: "TG" },
    conditions: {
      priceMin: rupees(0),
      priceMax: null,
      fuels: null,
      ownerType: null,
      paymentMode: null,
    },
    priority: 0,
    validFrom: "2026-01-01",
    validTo: null,
    sourceReference: "test",
    notes: null,
    ...overrides,
  };
}

const slab = (minRupees: number, maxRupees: number | null, rateBps: number): TaxRule =>
  rule({
    component: "road_tax",
    charge: { kind: "percent", rate: basisPoints(rateBps) },
    conditions: {
      priceMin: rupees(minRupees),
      priceMax: maxRupees === null ? null : rupees(maxRupees),
      fuels: null,
      ownerType: "individual",
      paymentMode: null,
    },
  });

export const telanganaRules: TaxRule[] = [
  slab(0, 5_00_000, 1_300),
  slab(5_00_000, 10_00_000, 1_400),
  slab(10_00_000, 20_00_000, 1_800),
  slab(20_00_000, 50_00_000, 2_000),
  slab(50_00_000, null, 2_100),
  rule({
    component: "road_tax",
    charge: { kind: "percent", rate: basisPoints(0) },
    conditions: {
      priceMin: rupees(0),
      priceMax: null,
      fuels: ["electric"],
      ownerType: null,
      paymentMode: null,
    },
    priority: 10,
    validTo: "2027-01-01",
    notes: "EV road tax waiver",
  }),
  rule({
    component: "registration",
    charge: { kind: "fixed", amount: rupees(0) },
    conditions: {
      priceMin: rupees(0),
      priceMax: null,
      fuels: ["electric"],
      ownerType: null,
      paymentMode: null,
    },
    priority: 10,
    validTo: "2027-01-01",
    notes: "EV registration fee waiver",
  }),
  rule({
    component: "road_safety_cess",
    charge: { kind: "fixed", amount: rupees(5_000) },
    validFrom: "2026-03-01",
  }),
  rule({ component: "registration", charge: { kind: "fixed", amount: rupees(600) } }),
  rule({ component: "hsrp", charge: { kind: "fixed", amount: rupees(1_100) } }),
  rule({ component: "smart_card", charge: { kind: "fixed", amount: rupees(200) } }),
  rule({
    component: "hypothecation",
    charge: { kind: "fixed", amount: rupees(1_500) },
    conditions: {
      priceMin: rupees(0),
      priceMax: null,
      fuels: null,
      ownerType: null,
      paymentMode: "loan",
    },
  }),
  rule({
    component: "tcs",
    jurisdiction: { level: "country", code: "IN" },
    charge: { kind: "percent", rate: basisPoints(100) },
    conditions: {
      priceMin: paise(rupees(10_00_000) + 1),
      priceMax: null,
      fuels: null,
      ownerType: null,
      paymentMode: null,
    },
  }),
];

export const insuranceBand: InsuranceBand = {
  low: basisPoints(249),
  high: basisPoints(289),
  source: "test band",
};

export function exShowroom(rupeesAmount: number): ExShowroomPrice {
  return { amount: rupees(rupeesAmount), source: "test price list", validFrom: "2026-01-01" };
}

export function engineInput(overrides: Partial<EngineInput> = {}): EngineInput {
  return {
    variant: thar,
    location: kondapur,
    ownerType: "individual",
    paymentMode: "cash",
    asOf: "2026-12-11",
    exShowroom: exShowroom(15_25_000),
    rules: telanganaRules,
    insurance: insuranceBand,
    ...overrides,
  };
}
