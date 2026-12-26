/** Stock a branch counted longer ago than this has to be checked again before anyone relies on it. */
export const STOCK_FRESH_DAYS = 7;

/** What a buyer is told about a branch's stock: never how many. */
export type Availability =
  | { kind: "in_stock"; confirmedAt: string }
  | { kind: "waiting"; days: number; confirmedAt: string }
  /** Nothing counted, or too long ago. */
  | { kind: "ask" };

export type StockCount = { available: number; waitingDays: number | null; confirmedAt: Date };

export const isStale = (confirmedAt: Date, now: Date): boolean =>
  now.getTime() - confirmedAt.getTime() > STOCK_FRESH_DAYS * 24 * 60 * 60 * 1_000;

export function availabilityOf(stock: StockCount | null, now: Date): Availability {
  if (!stock || isStale(stock.confirmedAt, now)) return { kind: "ask" };
  const confirmedAt = stock.confirmedAt.toISOString();
  if (stock.available > 0) return { kind: "in_stock", confirmedAt };
  return stock.waitingDays === null
    ? { kind: "ask" }
    : { kind: "waiting", days: stock.waitingDays, confirmedAt };
}
