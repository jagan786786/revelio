/**
 * In-memory PriceCheckRepository for tests: same upsert key and per-user scoping.
 */
import type { PriceCheck, StoredPriceCheck } from "../models/price-check.model.js";
import type { PriceCheckRepository } from "../repositories/price-check.repository.js";

export class InMemoryPriceCheckRepository implements PriceCheckRepository {
  private readonly rows = new Map<string, StoredPriceCheck & { userId: string }>();

  constructor(private readonly variantNames: Record<string, string> = {}) {}

  save(userId: string, check: PriceCheck): Promise<StoredPriceCheck | null> {
    const variantName = this.variantNames[check.variantId];
    if (variantName === undefined) return Promise.resolve(null);
    const key = [userId, check.variantId, check.pincode, check.ownerType, check.payment].join("|");
    const stored = { ...check, variantName, checkedAt: new Date().toISOString() };
    this.rows.delete(key); // re-insert so it is newest
    this.rows.set(key, { ...stored, userId });
    return Promise.resolve(stored);
  }

  list(userId: string, limit: number): Promise<StoredPriceCheck[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((row) => row.userId === userId)
        .reverse()
        .slice(0, limit)
        .map(({ userId: _owner, ...check }) => check),
    );
  }

  clear(userId: string): Promise<number> {
    let deleted = 0;
    for (const [key, row] of this.rows) {
      if (row.userId === userId) {
        this.rows.delete(key);
        deleted += 1;
      }
    }
    return Promise.resolve(deleted);
  }
}
