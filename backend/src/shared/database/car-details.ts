import type { PoolClient } from "pg";
import type { CarDetails } from "../domain/car-details.js";

/** SQL: a row of car_details (alias `d`) as CarDetails. JSON, so that numbers come as numbers. */
export const CAR_DETAILS = `
  json_build_object('bodyType', d.body_type, 'seats', d.seats, 'bootLitres', d.boot_litres,
                    'engineCc', d.engine_cc, 'powerBhp', d.power_bhp, 'mileage', d.mileage,
                    'rangeKm', d.range_km, 'airbags', d.airbags, 'source', d.source)`;

const SQL_SAVE = `
  INSERT INTO car_details AS d (variant_id, body_type, seats, boot_litres, engine_cc, power_bhp,
                                mileage, range_km, airbags, source, updated_by)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
  ON CONFLICT (variant_id) DO UPDATE
     SET body_type = EXCLUDED.body_type, seats = EXCLUDED.seats,
         boot_litres = EXCLUDED.boot_litres, engine_cc = EXCLUDED.engine_cc,
         power_bhp = EXCLUDED.power_bhp, mileage = EXCLUDED.mileage,
         range_km = EXCLUDED.range_km, airbags = EXCLUDED.airbags, source = EXCLUDED.source,
         updated_by = EXCLUDED.updated_by, updated_at = now()
   WHERE (d.body_type, d.seats, d.boot_litres, d.engine_cc, d.power_bhp, d.mileage, d.range_km,
          d.airbags, d.source)
         IS DISTINCT FROM
         (EXCLUDED.body_type, EXCLUDED.seats, EXCLUDED.boot_litres, EXCLUDED.engine_cc,
          EXCLUDED.power_bhp, EXCLUDED.mileage, EXCLUDED.range_km, EXCLUDED.airbags,
          EXCLUDED.source)`;

/** Whether anything changed. The activity log keeps what it was. */
export async function saveCarDetails(
  client: PoolClient,
  variantId: string,
  d: CarDetails,
  by: string,
): Promise<boolean> {
  const engine = [d.bodyType, d.seats, d.bootLitres, d.engineCc, d.powerBhp];
  const { rowCount } = await client.query(SQL_SAVE, [
    ...[variantId, ...engine, d.mileage, d.rangeKm, d.airbags, d.source, by],
  ]);
  return Boolean(rowCount);
}
