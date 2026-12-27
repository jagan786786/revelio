import type { Pool, PoolClient } from "pg";
import { announcePlaceRenamed } from "../../../shared/domain/market-source.js";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import {
  AreaNotFoundError,
  PincodeExistsError,
  RtoExistsError,
  RtoInOtherStateError,
  UnknownRtoError,
  UnknownStateError,
} from "../errors/catalogue.errors.js";
import { visibleOffer } from "../../../shared/database/visible-offer.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import type {
  Coverage,
  GeoPoint,
  Pincode,
  Place,
  PricedState,
  Rto,
  State,
} from "../models/area.model.js";
import type { AreaRepository } from "./area.repository.js";

const FOREIGN_KEY_VIOLATION = "23503";
const NOT_NULL_VIOLATION = "23502";

const SQL_STATES = `SELECT code, name FROM states ORDER BY name`;
const SQL_RTOS = `SELECT code, state_code AS "stateCode", name, district, city FROM rtos ORDER BY code`;
const SQL_PINCODES = `
  SELECT pincode, rto_code AS "rtoCode", locality, latitude::float8 AS latitude,
         longitude::float8 AS longitude
    FROM pincodes WHERE rto_code IS NOT NULL ORDER BY pincode`;

// How many cars have a price today in the state of `p`: prices are set for a state.
const CARS_PRICED = `
  (SELECT count(DISTINCT x.variant_id)::int FROM ex_showroom_prices x
     JOIN variants v ON v.id = x.variant_id AND v.is_active
    WHERE x.state_code = s.code AND x.withdrawn_at IS NULL
      AND x.valid_during @> (now() AT TIME ZONE 'Asia/Kolkata')::date) AS "carsPriced"`;
const PLACE = `
  p.pincode, p.locality, p.district, s.code AS "stateCode", s.name AS "stateName", ${CARS_PRICED}`;
const SQL_NEAREST = `
  SELECT ${PLACE} FROM (
    SELECT p.*,
           2 * 6371 * asin(sqrt(
             power(sin(radians(p.latitude - $1::float8) / 2), 2)
             + cos(radians($1::float8)) * cos(radians(p.latitude))
               * power(sin(radians(p.longitude - $2::float8) / 2), 2))) AS km
      FROM pincodes p WHERE p.latitude IS NOT NULL AND p.longitude IS NOT NULL) p
    JOIN states s ON s.code = p.state_code
   WHERE km <= $3 ORDER BY km, pincode LIMIT 1`;
const SQL_PLACE = `
  SELECT ${PLACE} FROM pincodes p JOIN states s ON s.code = p.state_code WHERE p.pincode = $1`;
// $1: what was typed and its other spellings, lower case, ready for LIKE. The best ones come first:
// the very name, then what begins with it, then a place in a district of that name, then the rest.
const SQL_SEARCH = `
  SELECT ${PLACE} FROM (
    SELECT p.*, CASE WHEN lower(p.locality) = ANY($1::text[]) OR p.pincode = ANY($1::text[]) THEN 0
                     WHEN lower(p.locality) LIKE ANY($2::text[]) OR p.pincode LIKE ANY($2::text[]) THEN 1
                     WHEN lower(p.district) LIKE ANY($2::text[]) THEN 2 ELSE 3 END AS rank
      FROM pincodes p
     WHERE ($4::text IS NULL OR p.state_code = $4)
       AND (p.pincode LIKE ANY($2::text[]) OR lower(p.locality) LIKE ANY($3::text[])
            OR lower(p.district) LIKE ANY($2::text[]))
     ORDER BY rank, p.locality, p.pincode LIMIT $5) p
    JOIN states s ON s.code = p.state_code ORDER BY rank, p.locality, p.pincode`;
const SQL_STATES_PRICED = `
  SELECT s.code, s.name, ${CARS_PRICED} FROM states s
   WHERE EXISTS (SELECT 1 FROM pincodes p WHERE p.state_code = s.code) ORDER BY s.name`;

// A pincode counts only where a car has a price.
const SQL_COVERED_PLACES = `
  SELECT p.pincode, p.locality, count(*) OVER ()::int AS total
    FROM pincodes p
   WHERE p.latitude IS NOT NULL
     AND p.state_code IN (SELECT x.state_code FROM ex_showroom_prices x
                            JOIN variants v ON v.id = x.variant_id
                           WHERE v.is_active AND x.withdrawn_at IS NULL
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
  ON CONFLICT (pincode) DO UPDATE
     SET rto_code = EXCLUDED.rto_code, locality = EXCLUDED.locality,
         latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude
   WHERE pincodes.rto_code IS NULL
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

  async findNearest({ latitude, longitude }: GeoPoint, withinKm: number): Promise<Place | null> {
    const values = [latitude, longitude, withinKm];
    const { rows } = await this.pool.query<Place>(SQL_NEAREST, values);
    return rows[0] ?? null;
  }

  async findPlace(pincode: string): Promise<Place | null> {
    return (await this.pool.query<Place>(SQL_PLACE, [pincode])).rows[0] ?? null;
  }

  async searchPlaces(names: string[], stateCode: string | null, limit: number): Promise<Place[]> {
    const typed = names.map((name) => name.toLowerCase());
    const safe = typed.map((name) => name.replace(/[\\%_]/g, "\\$&"));
    const values = [typed, safe.map((name) => `${name}%`), safe.map((name) => `%${name}%`)];
    return (await this.pool.query<Place>(SQL_SEARCH, [...values, stateCode, limit])).rows;
  }

  async listStates(): Promise<PricedState[]> {
    return (await this.pool.query<PricedState>(SQL_STATES_PRICED)).rows;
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
    // An RTO that isn't there gives the pincode no state either (0028), which is noticed first.
    const noState = (error as { code?: string }).code === NOT_NULL_VIOLATION;
    if (noState || isForeignKeyViolation(error)) throw new UnknownRtoError(rtoCode);
    if ((error as { constraint?: string }).constraint === "pincodes_rto_in_its_state") {
      throw new RtoInOtherStateError(pincode.pincode, rtoCode);
    }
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
