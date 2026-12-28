const LAKH = 100_000;

/** The budgets offered with one press, on-road. */
export const BUDGETS = [
  { id: "any", label: "Any", from: null, to: null },
  { id: "low", label: "Under ₹10 lakh", from: null, to: 10 * LAKH },
  { id: "middle", label: "₹10 to 15 lakh", from: 10 * LAKH, to: 15 * LAKH },
  { id: "high", label: "Over ₹15 lakh", from: 15 * LAKH, to: null },
] as const;
export type BudgetId = (typeof BUDGETS)[number]["id"];

export const headingFor = (id: BudgetId, placeName: string) =>
  ({
    any: `On sale near ${placeName}`,
    low: "Cars under ₹10 lakh, on the road",
    middle: "Cars from ₹10 to 15 lakh, on the road",
    high: "Cars over ₹15 lakh, on the road",
  })[id];
