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

/** The part of the cars page's address that asks for these: "?brand=Tata&to=1000000". */
export function searchHref({
  brand,
  budget,
  name,
}: {
  brand: string;
  budget: BudgetId;
  name: string;
}): string {
  const { from, to } = BUDGETS.find(({ id }) => id === budget) ?? BUDGETS[0];
  const params = new URLSearchParams({
    ...(brand && { brand }),
    ...(from !== null && { from: String(from) }),
    ...(to !== null && { to: String(to) }),
    ...(name.trim() && { q: name.trim() }),
  }).toString();
  return params && `?${params}`;
}
