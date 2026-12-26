/** MODEL: what a branch says it has of a car. */
export type StockInput = {
  available: number;
  /** For a car that isn't in stock. */
  waitingDays: number | null;
  /** 0 = nothing is counted yet. */
  expectedVersion: number;
};

export type Stock = {
  available: number;
  waitingDays: number | null;
  confirmedAt: Date;
  version: number;
};

/** Every car the branch can sell; `stock` is null until somebody counts it. */
export type CarStock = { variantId: string; variantName: string; stock: Stock | null };
