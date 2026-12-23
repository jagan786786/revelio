/**
 * REPOSITORY (interface + Postgres): the areas we cover. A pincode belongs to one RTO, and an
 * RTO to a state, which decides road tax. Adding a pincode opens it for pricing and showrooms.
 */
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import {
  AreaNotFoundError,
  PincodeExistsError,
  RtoExistsError,
  UnknownRtoError,
  UnknownStateError,
} from "../errors/catalogue.errors.js";
import type { Pincode, Rto, State } from "../models/area.model.js";

export interface AreaRepository {
  list(): Promise<{ states: State[]; rtos: Rto[]; pincodes: Pincode[] }>;
  addRto(rto: Omit<Rto, "stateCode">, by: string): Promise<Rto>;
  addPincode(pincode: Pincode, by: string): Promise<Pincode>;
  replacePincode(pincode: Pincode, by: string): Promise<Pincode>;
}

const FOREIGN_KEY_VIOLATION = "23503";

const SQL_STATES = `SELECT code, name FROM states ORDER BY name`;
const SQL_RTOS = `SELECT code, state_code AS "stateCode", name, district FROM rtos ORDER BY code`;
const SQL_PINCODES = `
  SELECT pincode, rto_code AS "rtoCode", locality, latitude::float8 AS latitude,
         longitude::float8 AS longitude
    FROM pincodes ORDER BY pincode`;

// The state is the first two letters of the RTO code (TG-07 → TG).
const SQL_ADD_RTO = `
  INSERT INTO rtos (code, state_code, name, district) VALUES ($1, left($1, 2), $2, $3)
  ON CONFLICT (code) DO NOTHING
  RETURNING state_code`;

const SQL_ADD_PINCODE = `
  INSERT INTO pincodes (pincode, rto_code, locality, latitude, longitude)
  VALUES ($1, $2, $3, $4, $5)
  ON CONFLICT (pincode) DO NOTHING
  RETURNING pincode`;

const SQL_REPLACE_PINCODE = `
  UPDATE pincodes SET rto_code = $2, locality = $3, latitude = $4, longitude = $5
   WHERE pincode = $1
  RETURNING pincode`;

export class PostgresAreaRepository implements AreaRepository {
  constructor(private readonly pool: Pool) {}

  async list() {
    const [states, rtos, pincodes] = await Promise.all([
      this.pool.query<State>(SQL_STATES),
      this.pool.query<Rto>(SQL_RTOS),
      this.pool.query<Pincode>(SQL_PINCODES),
    ]);
    return { states: states.rows, rtos: rtos.rows, pincodes: pincodes.rows };
  }

  async addRto(rto: Omit<Rto, "stateCode">, by: string): Promise<Rto> {
    try {
      return await withTransaction(this.pool, async (client) => {
        const { rows } = await client.query<{ state_code: string }>(SQL_ADD_RTO, [
          rto.code,
          rto.name,
          rto.district,
        ]);
        if (!rows[0]) throw new RtoExistsError(rto.code);
        const details = { name: rto.name, district: rto.district };
        await recordActivity(client, {
          by,
          action: "area.rto_added",
          entity: "area",
          entityId: rto.code,
          details,
        });
        return { ...rto, stateCode: rows[0].state_code };
      });
    } catch (error) {
      if (isForeignKeyViolation(error)) throw new UnknownStateError(rto.code.slice(0, 2));
      throw error;
    }
  }

  addPincode(pincode: Pincode, by: string): Promise<Pincode> {
    return withTransaction(this.pool, (client) => insertPincode(client, pincode, by));
  }

  replacePincode(pincode: Pincode, by: string): Promise<Pincode> {
    return withTransaction(this.pool, async (client) => {
      const saved = await writePincode(client, SQL_REPLACE_PINCODE, pincode);
      if (!saved) throw new AreaNotFoundError(pincode.pincode);
      await recordPincode(client, pincode, by, "area.pincode_updated");
      return pincode;
    });
  }
}

/** On the caller's transaction, so an import can use it too. */
export async function insertPincode(
  client: PoolClient,
  pincode: Pincode,
  by: string,
): Promise<Pincode> {
  const saved = await writePincode(client, SQL_ADD_PINCODE, pincode);
  if (!saved) throw new PincodeExistsError(pincode.pincode);
  await recordPincode(client, pincode, by, "area.pincode_added");
  return pincode;
}

async function writePincode(client: PoolClient, sql: string, pincode: Pincode): Promise<boolean> {
  const { rtoCode, locality, latitude, longitude } = pincode;
  const values = [pincode.pincode, rtoCode, locality, latitude, longitude];
  try {
    const { rowCount } = await client.query(sql, values);
    return (rowCount ?? 0) > 0;
  } catch (error) {
    if (isForeignKeyViolation(error)) throw new UnknownRtoError(rtoCode);
    throw error;
  }
}

function recordPincode(
  client: PoolClient,
  { pincode: entityId, ...details }: Pincode,
  by: string,
  action: `area.${string}`,
): Promise<void> {
  return recordActivity(client, { by, action, entity: "area", entityId, details });
}

function isForeignKeyViolation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === FOREIGN_KEY_VIOLATION;
}
