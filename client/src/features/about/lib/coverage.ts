import type { PricedState } from "@/services/fairquote";

/** Where we have prices, in words: "Checked prices so far: Telangana (4 cars). …" */
export function sayPriced(states: readonly PricedState[]): string {
  const priced = states
    .filter(({ carsPriced }) => carsPriced > 0)
    .map(
      ({ name, carsPriced }) =>
        `${name} (${String(carsPriced)} ${carsPriced === 1 ? "car" : "cars"})`,
    );
  if (priced.length === 0)
    return "We are checking the first prices now. None is shown before that.";
  if (priced.length === states.length) return "We have checked prices in all of them.";
  return `Checked prices so far: ${priced.join(", ")}. We add a place when we have checked its prices, not before.`;
}
