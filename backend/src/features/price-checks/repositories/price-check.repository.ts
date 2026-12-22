/**
 * REPOSITORY (interface): a buyer's price checks. Every method is scoped to one user.
 */
import type { PriceCheck, StoredPriceCheck } from "../models/price-check.model.js";

export interface PriceCheckRepository {
  /** Inserts or replaces the check with the same inputs. Null when the car or pincode is unknown. */
  save(userId: string, check: PriceCheck): Promise<StoredPriceCheck | null>;
  /** Newest first. */
  list(userId: string, limit: number): Promise<StoredPriceCheck[]>;
  /** Soft-deletes every live check of this user; returns how many. */
  clear(userId: string): Promise<number>;
}
