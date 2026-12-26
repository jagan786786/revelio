/** REPOSITORY (interface): a branch's stock, for the people who work there. */
import type { CarStock, Stock, StockInput } from "../models/inventory.model.js";

export type StockSaved =
  { outcome: "saved"; stock: Stock } | { outcome: "stale" } | { outcome: "not_sold_here" };

export interface InventoryRepository {
  list(userId: string, branchId: string): Promise<CarStock[]>;
  save(userId: string, branchId: string, variantId: string, input: StockInput): Promise<StockSaved>;
}
