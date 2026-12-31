import type { Showroom } from "@/services/fairquote";

type Quote = Pick<Showroom, "id" | "name" | "price" | "complete">;
type Mark = Quote & { /** Along the line, in %. */ at: number };
export type PriceLine = {
  marks: Mark[];
  fair: { from: number; to: number };
  lowest: Mark;
  highest: Mark;
};

/** Room at both ends, so that no mark is cut off. In %. */
const EDGE = 4;

/**
 * The showrooms' prices for one car on one line, with the stretch that is fair. Only prices with every
 * charge in them can be put side by side. Null when there is nothing to compare: fewer than two, or all
 * the same.
 */
export function priceLine(
  showrooms: readonly Quote[],
  { fairLow, fairHigh }: { fairLow: number; fairHigh: number },
): PriceLine | null {
  const quotes = showrooms.filter(({ complete }) => complete).sort((a, b) => a.price - b.price);
  const [first, last] = [quotes[0], quotes.at(-1)];
  if (!first || !last || first.price === last.price) return null;
  const start = Math.min(first.price, fairLow);
  const length = Math.max(last.price, fairHigh) - start;
  const at = (price: number) => EDGE + ((price - start) / length) * (100 - 2 * EDGE);
  const mark = (quote: Quote): Mark => ({ ...quote, at: at(quote.price) });
  return {
    marks: quotes.map(mark),
    fair: { from: at(fairLow), to: at(fairHigh) },
    lowest: mark(first),
    highest: mark(last),
  };
}
