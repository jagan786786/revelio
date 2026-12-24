import type { Pool } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import type { IsoDate } from "../../../shared/domain/pricing.js";
import { RuleVersionError } from "../../../shared/domain/pricing.errors.js";
import { SQL_INSERT_BAND } from "../../../shared/database/insurance-band.js";
import type { InsuranceVersion } from "../../../shared/domain/pricing.js";
import type { InsuranceRepository, NewInsuranceBand } from "./insurance.repository.js";

const SQL_INSURANCE = `
  SELECT id, state_code::text AS "stateCode", low_bps AS low, high_bps AS high,
         lower(valid_during) AS "validFrom", upper(valid_during) AS "validUntil", source
    FROM insurance_bands
   WHERE withdrawn_at IS NULL AND (upper_inf(valid_during) OR upper(valid_during) > $1::date)
   ORDER BY state_code, lower(valid_during)`;

const SQL_LOCK_STATE = `SELECT 1 FROM states WHERE code = $1 FOR NO KEY UPDATE`;

const SQL_OPEN_BAND = `
  SELECT id, lower(valid_during) AS valid_from FROM insurance_bands
   WHERE state_code = $1 AND withdrawn_at IS NULL AND upper_inf(valid_during)`;

const SQL_END_BAND = `
  UPDATE insurance_bands SET valid_during = daterange(lower(valid_during), $2::date) WHERE id = $1`;

const SQL_BAND_STATE = `
  SELECT state_code::text AS state_code FROM insurance_bands WHERE id = $1 AND withdrawn_at IS NULL`;

const SQL_BAND_BEFORE = `
  SELECT p.id FROM insurance_bands p
    JOIN insurance_bands w ON w.id = $1 AND upper_inf(w.valid_during) AND w.withdrawn_at IS NULL
   WHERE p.state_code = w.state_code AND p.withdrawn_at IS NULL
     AND upper(p.valid_during) = lower(w.valid_during)`;

const SQL_WITHDRAW_BAND = `UPDATE insurance_bands SET withdrawn_at = now() WHERE id = $1`;

export class PostgresInsuranceRepository implements InsuranceRepository {
  constructor(private readonly pool: Pool) {}
  async listInsurance(today: IsoDate): Promise<InsuranceVersion[]> {
    const { rows } = await this.pool.query<InsuranceVersion>(SQL_INSURANCE, [today]);
    return rows;
  }

  replaceInsurance(band: NewInsuranceBand): Promise<{ id: number }> {
    return withTransaction(this.pool, async (client) => {
      const state = await client.query(SQL_LOCK_STATE, [band.stateCode]);
      if (!state.rowCount) throw new RecordNotFoundError("state", band.stateCode);
      const open = await client.query<{ id: number; valid_from: IsoDate }>(SQL_OPEN_BAND, [
        band.stateCode,
      ]);
      const current = open.rows[0];
      if (current && band.effectiveFrom <= current.valid_from) {
        throw new RuleVersionError(`The new range must start after ${current.valid_from}.`);
      }
      if (current) await client.query(SQL_END_BAND, [current.id, band.effectiveFrom]);
      const { rows } = await client.query<{ id: number }>(SQL_INSERT_BAND, [
        band.stateCode,
        band.low,
        band.high,
        band.effectiveFrom,
        band.source,
      ]);
      const id = idOf(rows);
      const { by, ...details } = band;
      await recordActivity(client, {
        by,
        action: "insurance_band.replaced",
        entity: "insurance_band",
        entityId: id,
        details,
      });
      return { id };
    });
  }

  undoInsurance(id: number, by: string): Promise<{ reopenedId: number }> {
    return withTransaction(this.pool, async (client) => {
      const band = await client.query<{ state_code: string }>(SQL_BAND_STATE, [id]);
      const stateCode = band.rows[0]?.state_code;
      if (stateCode === undefined) throw new RecordNotFoundError("insurance range", id);
      await client.query(SQL_LOCK_STATE, [stateCode]);
      const before = await client.query<{ id: number }>(SQL_BAND_BEFORE, [id]);
      const reopenedId = before.rows[0]?.id;
      if (reopenedId === undefined) {
        throw new RuleVersionError("Only the latest range can be undone, and not the first one.");
      }
      await client.query(SQL_WITHDRAW_BAND, [id]);
      await client.query(SQL_END_BAND, [reopenedId, null]);
      await recordActivity(client, {
        by,
        action: "insurance_band.undone",
        entity: "insurance_band",
        entityId: id,
        details: { stateCode, reopenedId },
      });
      return { reopenedId };
    });
  }
}

function idOf(rows: { id: number }[]): number {
  const id = rows[0]?.id;
  if (id === undefined) throw new Error("INSERT … RETURNING returned no row");
  return id;
}
