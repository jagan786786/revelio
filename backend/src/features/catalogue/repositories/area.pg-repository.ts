import type { Pool, PoolClient } from "pg";
import { announcePlaceRenamed } from "../../../shared/domain/market-source.js";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import {
  AreaNotFoundError,
  PincodeExistsError,
  RtoExistsError,
  UnknownRtoError,
  UnknownStateError,
} from "../errors/catalogue.errors.js";
import { visibleOffer } from "../../../shared/database/visible-offer.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  Coverage,
  GeoPoint,
  NearestPincode,
  Pincode,
  Rto,
  State,
} from "../models/area.model.js";
import type { AreaRepository } from "./area.repository.js";

const FOREIGN_KEY_VIOLATION = "23503";

const SQL_STATES = `SELECT code, name FROM states ORDER BY name`;
const SQL_RTOS = `SELECT code, state_code AS "stateCode", name, district, city FROM rtos ORDER BY code`;
const SQL_PINCODES = `
  SELECT pincode, rto_code AS "rtoCode", locality, latitude::float8 AS latitude,
         longitude::float8 AS longitude
    FROM pincodes ORDER BY pincode`;

const SQL_NEAREST = `
  SELECT pincode, locality FROM (
    SELECT p.pincode, p.locality,
           2 * 6371 * asin(sqrt(
             power(sin(radians(p.latitude - $1::float8) / 2), 2)
             + cos(radians($1::float8)) * cos(radians(p.latitude))
               * power(sin(radians(p.longitude - $2::float8) / 2), 2))) AS km
      FROM pincodes p WHERE p.latitude IS NOT NULL AND p.longitude IS NOT NULL) near
   WHERE km <= $3 ORDER BY km, pincode LIMIT 1`;

// A pincode counts only where a car has a price.
const SQL_COVERED_PLACES = `
  SELECT p.pincode, p.locality, count(*) OVER ()::int AS total
    FROM pincodes p JOIN rtos r ON r.code = p.rto_code
   WHERE p.latitude IS NOT NULL
     AND EXISTS (SELECT 1 FROM ex_showroom_prices x JOIN variants v ON v.id = x.variant_id
                  WHERE x.state_code = r.state_code AND v.is_active AND x.withdrawn_at IS NULL
                    AND x.valid_during @> (now() AT TIME ZONE 'Asia/Kolkata')::date)
   ORDER BY p.locality, p.pincode LIMIT 12`;
const SQL_COVERED_CARS = `
  SELECT v.id AS "variantId", concat_ws(' ', b.name, m.name, v.name) AS name,
         (SELECT count(*)::int FROM showroom_offers o JOIN showrooms s ON s.id = o.showroom_id
           WHERE o.variant_id = v.id AND s.is_active AND ${visibleOffer("$1", "$2")}) AS quotes
    FROM variants v JOIN models m ON m.id = v.model_id JOIN brands b ON b.id = m.brand_id
   WHERE v.is_active
     AND EXISTS (SELECT 1 FROM ex_showroom_prices x
                  WHERE x.variant_id = v.id AND x.withdrawn_at IS NULL
                    AND x.valid_during @> $1::date)
   ORDER BY name`;

// The state is the first two letters of the RTO code (TG-07 → TG).
const SQL_ADD_RTO = `
  INSERT INTO rtos (code, state_code, name, district, city) VALUES ($1, left($1, 2), $2, $3, $4)
  ON CONFLICT (code) DO NOTHING
  RETURNING state_code`;

const SQL_REPLACE_RTO = `
  UPDATE rtos SET name = $2, district = $3, city = $4 WHERE code = $1 RETURNING state_code`;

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
  constructor(
    private readonly pool: Pool,
    /** As on the Showrooms page: buyers don't see a quote older than this. */
    private readonly hideQuotesAfterDays: number,
  ) {}

  async findNearest(
    { latitude, longitude }: GeoPoint,
    withinKm: number,
  ): Promise<NearestPincode | null> {
    const values = [latitude, longitude, withinKm];
    const { rows } = await this.pool.query<NearestPincode>(SQL_NEAREST, values);
    return rows[0] ?? null;
  }

  async list() {
    const [states, rtos, pincodes] = await Promise.all([
      this.pool.query<State>(SQL_STATES),
      this.pool.query<Rto>(SQL_RTOS),
      this.pool.query<Pincode>(SQL_PINCODES),
    ]);
    return { states: states.rows, rtos: rtos.rows, pincodes: pincodes.rows };
  }

  async coverage(today: IsoDate): Promise<Coverage> {
    const places = await this.pool.query<{ pincode: string; locality: string; total: number }>(
      SQL_COVERED_PLACES,
    );
    const cars = await this.pool.query<Coverage["cars"][number]>(SQL_COVERED_CARS, [
      today,
      this.hideQuotesAfterDays,
    ]);
    return {
      places: {
        total: places.rows[0]?.total ?? 0,
        examples: places.rows.map(({ pincode, locality }) => ({ pincode, locality })),
      },
      cars: cars.rows,
    };
  }

  async addRto(rto: Omit<Rto, "stateCode">, by: string): Promise<Rto> {
    try {
      return await withTransaction(this.pool, async (client) => {
        const { rows } = await client.query<{ state_code: string }>(SQL_ADD_RTO, [
          rto.code,
          rto.name,
          rto.district,
          rto.city,
        ]);
        if (!rows[0]) throw new RtoExistsError(rto.code);
        const details = { name: rto.name, district: rto.district, city: rto.city };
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

  replaceRto(rto: Omit<Rto, "stateCode">, by: string): Promise<Rto> {
    const { code, name, district, city } = rto;
    return withTransaction(this.pool, async (client) => {
      const values = [code, name, district, city];
      const { rows } = await client.query<{ state_code: string }>(SQL_REPLACE_RTO, values);
      if (!rows[0]) throw new UnknownRtoError(code);
      await recordActivity(client, {
        ...{ by, action: "area.rto_updated", entity: "area", entityId: code },
        details: { name, district, city },
      });
      await announcePlaceRenamed(client, code);
      return { ...rto, stateCode: rows[0].state_code };
    });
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
): Promise<unknown> {
  return recordActivity(client, { by, action, entity: "area", entityId, details });
}

function isForeignKeyViolation(error: unknown): boolean {
  return (error as { code?: unknown } | null)?.code === FOREIGN_KEY_VIOLATION;
}
