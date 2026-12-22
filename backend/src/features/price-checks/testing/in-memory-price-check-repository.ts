/**
 * In-memory PriceCheckRepository for tests: same upsert key, per-user scoping and soft
 * delete (clearing hides rows; saving the same inputs brings the row back).
 */
import type { PriceCheck, StoredPriceCheck } from "../models/price-check.model.js";
import type { PriceCheckRepository } from "../repositories/price-check.repository.js";

export class InMemoryPriceCheckRepository implements PriceCheckRepository {
  private readonly rows = new Map<
    string,
    StoredPriceCheck & { userId: string; deleted: boolean }
  >();

  constructor(private readonly variantNames: Record<string, string> = {}) {}

  save(userId: string, check: PriceCheck): Promise<StoredPriceCheck | null> {
    const variantName = this.variantNames[check.variantId];
    if (variantName === undefined) return Promise.resolve(null);
    const key = [userId, check.variantId, check.pincode, check.ownerType, check.payment].join("|");
    const stored = { ...check, variantName, checkedAt: new Date().toISOString() };
    this.rows.delete(key); // re-insert (Map order) so it is newest; this is the fake's index
    this.rows.set(key, { ...stored, userId, deleted: false });
    return Promise.resolve(stored);
  }

  list(userId: string, limit: number): Promise<StoredPriceCheck[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((row) => row.userId === userId && !row.deleted)
        .reverse()
        .slice(0, limit)
        .map(({ userId: _owner, deleted: _d, ...check }) => check),
    );
  }

  clear(userId: string): Promise<number> {
    let cleared = 0;
    for (const row of this.rows.values()) {
      if (row.userId === userId && !row.deleted) {
        row.deleted = true;
        cleared += 1;
      }
    }
    return Promise.resolve(cleared);
  }
}
