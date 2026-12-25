import type { FuelKind } from "./fuels";
import { FUELS } from "./fuels";
import type { CostsQuestion, LoanInput } from "@/services/fairquote";

export type CostInputs = {
  price: number;
  downPayment: number;
  annualRatePercent: number;
  years: number;
  fuel: FuelKind;
  kmPerYear: number;
  kmPerUnit: number;
  pricePerUnit: number;
  insurancePerYear: number;
  servicingPerYear: number;
  resalePercent: number;
};

/** Round starting figures, to be changed: not today's rates, and for this car only the kind of fuel. */
export function startingInputs(price: number, fuel: FuelKind = "petrol"): CostInputs {
  return {
    price,
    downPayment: Math.round((price * 0.2) / 1_000) * 1_000,
    annualRatePercent: 9,
    years: 5,
    fuel,
    kmPerYear: 12_000,
    ...FUELS[fuel].start,
    insurancePerYear: Math.round((price * 0.025) / 500) * 500,
    servicingPerYear: 8_000,
    resalePercent: 50,
  };
}

export type Problems = Partial<Record<keyof CostInputs, string>>;

/** What can't be worked out, by field. Empty = go. */
export function findProblems(inputs: CostInputs): Problems {
  const problems: Problems = {};
  const need = (field: keyof CostInputs, ok: boolean, message: string) => {
    if (!ok) problems[field] = message;
  };
  need("price", inputs.price >= 1, "Enter the on-road price");
  need("downPayment", inputs.downPayment <= inputs.price, "More than the price");
  need("annualRatePercent", inputs.annualRatePercent <= 40, "40% at most");
  need(
    "years",
    Number.isInteger(inputs.years * 12) && inputs.years > 0 && inputs.years <= 10,
    "Whole months, up to 10 years",
  );
  need(
    "kmPerYear",
    Number.isInteger(inputs.kmPerYear) && inputs.kmPerYear >= 100 && inputs.kmPerYear <= 200_000,
    "100 to 2,00,000 km",
  );
  need("kmPerUnit", inputs.kmPerUnit >= 1 && inputs.kmPerUnit <= 100, "1 to 100 km");
  need("pricePerUnit", inputs.pricePerUnit <= 1_000, "₹1,000 at most");
  need("resalePercent", inputs.resalePercent <= 100, "100% at most");
  return problems;
}

const toLoan = (inputs: CostInputs): LoanInput => ({
  price: inputs.price,
  downPayment: inputs.downPayment,
  annualRatePercent: inputs.annualRatePercent,
  months: Math.round(inputs.years * 12),
});

const toRunning = (inputs: CostInputs): CostsQuestion["running"] => ({
  purchase: inputs.price,
  kmPerYear: inputs.kmPerYear,
  kmPerUnit: inputs.kmPerUnit,
  pricePerUnit: inputs.pricePerUnit,
  insurancePerYear: inputs.insurancePerYear,
  servicingPerYear: inputs.servicingPerYear,
  resalePercent: inputs.resalePercent,
});

export const toQuestion = (inputs: CostInputs): CostsQuestion => ({
  loan: toLoan(inputs),
  running: toRunning(inputs),
});
