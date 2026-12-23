/**
 * REPOSITORY (Postgres): price checks. Parameterised SQL; every statement has
 * `WHERE user_id = $1` (or inserts it), so one user can never read or change another's.
 *
 * Saving is an upsert on the primary key (user, car, pincode, owner, payment): a retry or a
 * second tab sending the same check updates one row, never duplicates it.
 *
 * Soft delete: clearing sets deleted_at; nothing is removed. Reads skip cleared rows, and
 * checking the same car again brings its row back with the new prices.
 */
import type { Pool } from "pg";
import { withOpenAccount } from "../../../shared/database/open-account.js";
import type { PriceCheck, StoredPriceCheck } from "../models/price-check.model.js";
import type { PriceCheckRepository } from "./price-check.repository.js";

type Row = {
  variant_id: string;
  variant_name: string;
  pincode: string;
  owner_type: PriceCheck["ownerType"];
  payment: PriceCheck["payment"];
  fair_low_paise: string;
  fair_high_paise: string;
  checked_at: Date;
};

const VARIANT_NAME = `
  (SELECT concat_ws(' ', b.name, m.name, v.name)
     FROM variants v JOIN models m ON m.id = v.model_id JOIN brands b ON b.id = m.brand_id
    WHERE v.id = pc.variant_id) AS variant_name`;

const SQL_SAVE = `
  WITH saved AS (
    INSERT INTO price_checks AS pc
      (user_id, variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (user_id, variant_id, pincode, owner_type, payment) DO UPDATE
      SET fair_low_paise = EXCLUDED.fair_low_paise,
          fair_high_paise = EXCLUDED.fair_high_paise,
          checked_at = now(),
          deleted_at = NULL
    RETURNING *
  )
  SELECT pc.*, ${VARIANT_NAME} FROM saved pc`;

const SQL_LIST = `
  SELECT pc.*, ${VARIANT_NAME}
    FROM price_checks pc
   WHERE pc.user_id = $1 AND pc.deleted_at IS NULL
   ORDER BY pc.checked_at DESC
   LIMIT $2`;

const SQL_CLEAR = `
  UPDATE price_checks SET deleted_at = now() WHERE user_id = $1 AND deleted_at IS NULL`;

const FOREIGN_KEY_VIOLATION = "23503";

export class PostgresPriceCheckRepository implements PriceCheckRepository {
  constructor(private readonly pool: Pool) {}

  async save(userId: string, check: PriceCheck): Promise<StoredPriceCheck | null> {
    try {
      const { rows } = await withOpenAccount(this.pool, userId, (client) =>
        client.query<Row>(SQL_SAVE, [
          userId,
          check.variantId,
          check.pincode,
          check.ownerType,
          check.payment,
          check.fairLowPaise,
          check.fairHighPaise,
        ]),
      );
      const row = rows[0];
      if (!row) throw new Error("price check upsert returned no row");
      return toStored(row);
    } catch (error) {
      if ((error as { code?: string }).code === FOREIGN_KEY_VIOLATION) return null;
      throw error;
    }
  }

  async list(userId: string, limit: number): Promise<StoredPriceCheck[]> {
    const { rows } = await this.pool.query<Row>(SQL_LIST, [userId, limit]);
    return rows.map(toStored);
  }

  async clear(userId: string): Promise<number> {
    const { rowCount } = await this.pool.query(SQL_CLEAR, [userId]);
    return rowCount ?? 0;
  }
}

function toStored(row: Row): StoredPriceCheck {
  return {
    variantId: row.variant_id,
    variantName: row.variant_name,
    pincode: row.pincode,
    ownerType: row.owner_type,
    payment: row.payment,
    fairLowPaise: Number(row.fair_low_paise),
    fairHighPaise: Number(row.fair_high_paise),
    checkedAt: row.checked_at.toISOString(),
  };
}
