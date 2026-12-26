export type Stock = {
  available: number;
  waitingDays: number | null;
  confirmedAt: string;
  version: number;
  /** Counted too long ago to be relied on. */
  needsRecheck: boolean;
};
/** `stock` is null until somebody counts it. */
export type CarStock = { variantId: string; variantName: string; stock: Stock | null };
export type StockCount = {
  available: number;
  waitingDays: number | null;
  /** 0 for the first count. */
  expectedVersion: number;
};
