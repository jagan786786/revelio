/**
 * SERVICE: a buyer's price-check history.
 */
import { UnknownCarOrPincodeError } from "../errors/price-check.errors.js";
import type { PriceCheck, StoredPriceCheck } from "../models/price-check.model.js";
import type { PriceCheckRepository } from "../repositories/price-check.repository.js";

/** Same as the app keeps on screen. */
export const HISTORY_LIMIT = 50;

export class PriceCheckService {
  constructor(private readonly repository: PriceCheckRepository) {}

  async save(userId: string, check: PriceCheck): Promise<StoredPriceCheck> {
    const stored = await this.repository.save(userId, check);
    if (!stored) throw new UnknownCarOrPincodeError();
    return stored;
  }

  list(userId: string): Promise<StoredPriceCheck[]> {
    return this.repository.list(userId, HISTORY_LIMIT);
  }

  clear(userId: string): Promise<number> {
    return this.repository.clear(userId);
  }
}
