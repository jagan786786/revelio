/** SERVICE: a branch's stock. */
import { CarNotSoldHereError, StaleStockError } from "../errors/inventory.errors.js";
import type { CarStock, Stock, StockInput } from "../models/inventory.model.js";
import type { InventoryRepository } from "../repositories/inventory.repository.js";

export class InventoryService {
  constructor(private readonly repository: InventoryRepository) {}

  list(userId: string, branchId: string): Promise<CarStock[]> {
    return this.repository.list(userId, branchId);
  }

  async save(
    userId: string,
    branchId: string,
    variantId: string,
    input: StockInput,
  ): Promise<Stock> {
    const result = await this.repository.save(userId, branchId, variantId, input);
    switch (result.outcome) {
      case "saved":
        return result.stock;
      case "stale":
        throw new StaleStockError();
      case "not_sold_here":
        throw new CarNotSoldHereError();
    }
  }
}
