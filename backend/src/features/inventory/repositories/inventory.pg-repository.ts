/**
 * REPOSITORY (Postgres): stock by branch and car. Two people saving at once: the version decides, in
 * the UPDATE itself, so one of them is told instead of silently overwritten.
 */
import type { Pool } from "pg";
import { branchAccess, holdBranchAccess } from "../../../shared/database/branch-access.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { CarStock, Stock, StockInput } from "../models/inventory.model.js";
import type { InventoryRepository, StockSaved } from "./inventory.repository.js";

const STOCK = `available, waiting_days AS "waitingDays", confirmed_at AS "confirmedAt", version`;

// Cars still on sale, and any that isn't but was counted here.
const SQL_LIST = `
  SELECT v.id AS "variantId", concat_ws(' ', c.name, m.name, v.name) AS "variantName",
         i.available, i.waiting_days AS "waitingDays", i.confirmed_at AS "confirmedAt", i.version
    FROM dealer_branches b
    JOIN showrooms s ON s.id = b.showroom_id
    JOIN brands c ON c.id = s.brand_id
    JOIN models m ON m.brand_id = c.id
    JOIN variants v ON v.model_id = m.id
    LEFT JOIN inventory i ON i.branch_id = b.id AND i.variant_id = v.id
   WHERE b.id = $1 AND (v.is_active OR i.version IS NOT NULL)
   ORDER BY m.name, v.name, v.id`;

const SQL_SOLD_HERE = `
  SELECT 1 FROM variants v JOIN models m ON m.id = v.model_id
    JOIN showrooms s ON s.brand_id = m.brand_id
   WHERE v.id = $1 AND s.id = $2`;
const SQL_FIRST = `
  INSERT INTO inventory (branch_id, variant_id, available, waiting_days, counted_by)
  VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING ${STOCK}`;
const SQL_NEXT = `
  UPDATE inventory SET available = $3, waiting_days = $4, counted_by = $5, confirmed_at = now(),
                       version = version + 1
   WHERE branch_id = $1 AND variant_id = $2 AND version = $6 RETURNING ${STOCK}`;
// The answer to the first try was lost: it is this same count, one version on.
const SQL_RETRIED = `
  SELECT ${STOCK} FROM inventory
   WHERE branch_id = $1 AND variant_id = $2 AND available = $3
     AND waiting_days IS NOT DISTINCT FROM $4 AND counted_by = $5 AND version = $6::int + 1`;

type ListRow = Pick<CarStock, "variantId" | "variantName"> & {
  [K in keyof Stock]: Stock[K] | null;
};

export class PostgresInventoryRepository implements InventoryRepository {
  constructor(private readonly pool: Pool) {}

  async list(userId: string, branchId: string): Promise<CarStock[]> {
    await branchAccess(this.pool, userId, branchId, "manager");
    const { rows } = await this.pool.query<ListRow>(SQL_LIST, [branchId]);
    return rows.map(({ variantId, variantName, available, waitingDays, confirmedAt, version }) => ({
      variantId,
      variantName,
      stock:
        available === null || confirmedAt === null || version === null
          ? null
          : { available, waitingDays, confirmedAt, version },
    }));
  }

  save(
    userId: string,
    branchId: string,
    variantId: string,
    { available, waitingDays, expectedVersion }: StockInput,
  ): Promise<StockSaved> {
    return withTransaction(this.pool, async (client): Promise<StockSaved> => {
      const { showroomId } = await holdBranchAccess(client, userId, branchId, "manager");
      const sold = await client.query(SQL_SOLD_HERE, [variantId, showroomId]);
      if (sold.rowCount === 0) return { outcome: "not_sold_here" };
      const values = [branchId, variantId, available, waitingDays, userId];
      const saved =
        expectedVersion === 0
          ? await client.query<Stock>(SQL_FIRST, values)
          : await client.query<Stock>(SQL_NEXT, [...values, expectedVersion]);
      const stock =
        saved.rows[0] ??
        (await client.query<Stock>(SQL_RETRIED, [...values, expectedVersion])).rows[0];
      return stock ? { outcome: "saved", stock } : { outcome: "stale" };
    });
  }
}
