/**
 * REPOSITORY (Postgres): catalogue writes. Every value is a bound parameter. Each write is
 * one transaction; uniqueness is left to the database (primary key / unique constraints), so
 * two admins creating the same showroom at once get one row and one 409. A refused write is
 * rolled back whole, so a mistyped brand or model isn't left behind by a save that failed.
 */
import { CAR_PHOTO, firstCarPhoto } from "../../../shared/database/car-photos.js";
import { CAR_DETAILS, saveCarDetails } from "../../../shared/database/car-details.js";
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { announceOffersChanged } from "../../../shared/domain/offers-changed.js";
import { contactConfirmed } from "../../../shared/database/confirmed-contact.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import type {
  AdminCar,
  AdminShowroom,
  CarChanges,
  NewVariant,
  ShowroomRecord,
} from "../models/catalogue.model.js";
import { findRuleGaps, SQL_SHARE_RULES } from "../../../shared/database/rule-coverage.js";
import type { RuleProblemFinder } from "../../../shared/domain/pricing.js";
import { RulesIncompleteError } from "../../../shared/domain/pricing.errors.js";
import { todayInIndia } from "../../../shared/utils/time.js";
import { VariantExistsError } from "../errors/catalogue.errors.js";
import type { CatalogueRepository, ShowroomWriteResult } from "./catalogue.repository.js";

const PG_UNIQUE_VIOLATION = "23505";

type ShowroomRow = {
  id: string;
  brand: string;
  name: string;
  address: string;
  area: string;
  pincode: string;
  latitude: string;
  longitude: string;
  phone: string;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  opening_hours: string | null;
  is_active: boolean;
  version: number;
  email_confirmed: boolean;
  whatsapp_confirmed: boolean;
};

const SQL_LIST = `
  SELECT s.id, b.name AS brand, s.name, s.address, s.area, s.pincode, s.latitude, s.longitude,
         s.phone, s.whatsapp, s.email, s.website, s.opening_hours, s.is_active, s.version,
         ${contactConfirmed("email", "s")} AS email_confirmed,
         ${contactConfirmed("whatsapp", "s")} AS whatsapp_confirmed
    FROM showrooms s JOIN brands b ON b.id = s.brand_id
   ORDER BY b.name, s.name`;

// A showroom needs the RTO too: its quotes count for that city in the price trends.
const SQL_PINCODE = `
  SELECT latitude, longitude FROM pincodes WHERE pincode = $1 AND rto_code IS NOT NULL`;

// Returns the brand's id, creating the brand the first time (the no-op update makes
// RETURNING work for an existing row too).
const SQL_BRAND = `
  INSERT INTO brands (name) VALUES ($1)
  ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
  RETURNING id`;

const SQL_INSERT_SHOWROOM = `
  INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude,
                         phone, whatsapp, email, website, opening_hours, is_active)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
  ON CONFLICT (id) DO NOTHING
  RETURNING version, ${contactConfirmed("email", "showrooms")} AS email_confirmed,
            ${contactConfirmed("whatsapp", "showrooms")} AS whatsapp_confirmed`;

const SQL_UPDATE_SHOWROOM = `
  UPDATE showrooms
     SET brand_id = $2, name = $3, address = $4, area = $5, pincode = $6, latitude = $7,
         longitude = $8, phone = $9, whatsapp = $10, email = $11, website = $12,
         opening_hours = $13, is_active = $14, version = version + 1
   WHERE id = $1 AND ($15::int IS NULL OR version = $15)
  RETURNING version, ${contactConfirmed("email", "showrooms")} AS email_confirmed,
            ${contactConfirmed("whatsapp", "showrooms")} AS whatsapp_confirmed`;

// Locked: of two saves at once, the second compares with what the first one left.
const SQL_BEFORE = `
  SELECT email, whatsapp, is_active, latitude::float8 AS latitude, longitude::float8 AS longitude
    FROM showrooms WHERE id = $1 FOR UPDATE`;

// Who answers for the address and number it has now: whoever typed them. If that isn't on record,
// whoever saves the showroom next.
const SQL_CONTACT_ENTRIES = `
  INSERT INTO showroom_contact_entries (showroom_id, channel, contact_version, created_by)
  SELECT s.id, contact.channel, contact.version, $2
    FROM showrooms s
   CROSS JOIN LATERAL (VALUES ('email', s.email, s.email_version),
                              ('whatsapp', s.whatsapp, s.whatsapp_version))
              AS contact (channel, address, version)
   WHERE s.id = $1 AND contact.address IS NOT NULL
  ON CONFLICT (showroom_id, channel, contact_version) DO NOTHING`;

const SQL_SHOWROOM_EXISTS = `SELECT 1 FROM showrooms WHERE id = $1`;

const SQL_CARS = `
  SELECT v.id, b.name AS brand, m.name AS model, v.name, v.fuel, v.transmission,
         v.is_active AS "isActive",
         ARRAY(SELECT p.state_code::text FROM ex_showroom_prices p
                WHERE p.variant_id = v.id AND p.withdrawn_at IS NULL
                  AND p.valid_during @> $1::date
                ORDER BY p.state_code) AS "pricedIn",
         CASE WHEN d.variant_id IS NOT NULL THEN ${CAR_DETAILS} END AS details,
         CASE WHEN f.id IS NOT NULL THEN ${CAR_PHOTO} END AS photo
    FROM variants v
    LEFT JOIN car_details d ON d.variant_id = v.id
    LEFT JOIN ${firstCarPhoto("v.model_id")}
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   ORDER BY b.name, m.name, v.name`;

const SQL_UPDATE_CAR = `
  UPDATE variants SET name = $2, fuel = $3::fuel_type, transmission = $4::transmission_type,
                      is_active = $5
   WHERE id = $1
  RETURNING id`;

// `old` is the row before the update, to tell whether anything changed.
const SQL_REIMPORT_CAR = `
  UPDATE variants v SET name = $2, fuel = $3::fuel_type, transmission = $4::transmission_type
    FROM variants old, models m, brands b
   WHERE v.id = $1 AND old.id = v.id AND m.id = v.model_id AND b.id = m.brand_id
     AND b.name = $5 AND m.name = $6
  RETURNING (old.name, old.fuel, old.transmission) IS DISTINCT FROM (v.name, v.fuel, v.transmission)
            AS changed`;

const SQL_INSERT_VARIANT = `
  WITH model AS (
    INSERT INTO models (brand_id, name) VALUES ($2, $3)
    ON CONFLICT (brand_id, name) DO UPDATE SET name = EXCLUDED.name
    RETURNING id
  )
  INSERT INTO variants (id, model_id, name, fuel, transmission)
  SELECT $1, model.id, $4, $5::fuel_type, $6::transmission_type FROM model
  ON CONFLICT DO NOTHING
  RETURNING id`;

export class PostgresCatalogueRepository implements CatalogueRepository {
  constructor(
    private readonly pool: Pool,
    /** A car is offered only where every kind of buyer can be priced (the pricing engine). */
    private readonly findRuleProblems: RuleProblemFinder,
  ) {}

  async listShowrooms(): Promise<AdminShowroom[]> {
    const { rows } = await this.pool.query<ShowroomRow>(SQL_LIST);
    return rows.map(toShowroom);
  }

  createShowroom(showroom: ShowroomRecord, by: string): Promise<ShowroomWriteResult> {
    return withTransaction(
      this.pool,
      (client) => insertShowroom(client, showroom, by),
      (result) => result.ok,
    );
  }

  replaceShowroom(
    showroom: ShowroomRecord,
    version: number | null,
    by: string,
  ): Promise<ShowroomWriteResult> {
    return withTransaction(
      this.pool,
      (client) =>
        writeShowroom(client, showroom, { sql: SQL_UPDATE_SHOWROOM, extra: [version], by }),
      (result) => result.ok,
    );
  }

  async listCars(asOf: string): Promise<AdminCar[]> {
    const { rows } = await this.pool.query<AdminCar>(SQL_CARS, [asOf]);
    return rows;
  }

  async updateCar(car: CarChanges, by: string): Promise<"updated" | "not_found" | "exists"> {
    try {
      return await withTransaction(this.pool, async (client) => {
        const { rowCount } = await client.query(SQL_UPDATE_CAR, [
          car.id,
          car.name,
          car.fuel,
          car.transmission,
          car.isActive,
        ]);
        if (!rowCount) return "not_found";
        if (car.details) await saveCarDetails(client, car.id, car.details, by);
        await assertPriceable(client, this.findRuleProblems, car.id);
        const { id, ...details } = car;
        await recordActivity(client, {
          by,
          action: "car.updated",
          entity: "car",
          entityId: id,
          details,
        });
        return "updated";
      });
    } catch (error) {
      // The same brand, model, name, fuel and gearbox as another car.
      if ((error as { code?: unknown } | null)?.code === PG_UNIQUE_VIOLATION) return "exists";
      throw error;
    }
  }

  createVariant(variant: NewVariant, by: string): Promise<boolean> {
    return withTransaction(
      this.pool,
      (client) => insertCar(client, variant, by),
      (created) => created,
    );
  }
}

/** After a car changes or is shown again: refuses it if our tax rules can't price it everywhere. */
async function assertPriceable(
  client: PoolClient,
  findProblems: RuleProblemFinder,
  variantId: string,
): Promise<void> {
  await client.query(SQL_SHARE_RULES);
  const [gap] = await findRuleGaps(client, findProblems, todayInIndia(new Date()), { variantId });
  if (gap) throw new RulesIncompleteError(`${gap.problem} Add the tax rule first.`);
}

/**
 * Adds a car, or brings the one with this id up to date: the same file can be uploaded again
 * after fixing a row. The id stays with its brand and model; for another model it is refused, as
 * is a second id for a car we have.
 */
export async function upsertCar(
  client: PoolClient,
  findProblems: RuleProblemFinder,
  variant: NewVariant,
  by: string,
): Promise<void> {
  if (await insertCar(client, variant, by)) return;
  const { id, brand, model, name, fuel, transmission, details } = variant;
  try {
    const values = [id, name, fuel, transmission, brand, model];
    const { rows } = await client.query<{ changed: boolean }>(SQL_REIMPORT_CAR, values);
    if (!rows[0]) throw new VariantExistsError(id);
    const detailed = details !== undefined && (await saveCarDetails(client, id, details, by));
    if (!rows[0].changed && !detailed) return;
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === PG_UNIQUE_VIOLATION) {
      throw new VariantExistsError(id);
    }
    throw error;
  }
  await assertPriceable(client, findProblems, id);
  await recordActivity(client, {
    by,
    action: "car.updated",
    entity: "car",
    entityId: id,
    details: { name, fuel, transmission, ...(details && { details }) },
  });
}

/** False when it exists already. On the caller's transaction, so an import can use it too. */
export async function insertCar(
  client: PoolClient,
  variant: NewVariant,
  by: string,
): Promise<boolean> {
  const brandId = await brandIdFor(client, variant.brand);
  const { rows } = await client.query(SQL_INSERT_VARIANT, [
    variant.id,
    brandId,
    variant.model,
    variant.name,
    variant.fuel,
    variant.transmission,
  ]);
  if (rows.length === 0) return false;
  if (variant.details) await saveCarDetails(client, variant.id, variant.details, by);
  const { id, ...details } = variant;
  await recordActivity(client, { by, action: "car.added", entity: "car", entityId: id, details });
  return true;
}

export const insertShowroom = (client: PoolClient, showroom: ShowroomRecord, by: string) =>
  writeShowroom(client, showroom, { sql: SQL_INSERT_SHOWROOM, extra: [], by });

type ShowroomWrite = { sql: string; extra: unknown[]; by: string };

async function writeShowroom(
  client: PoolClient,
  showroom: ShowroomRecord,
  { sql, extra, by }: ShowroomWrite,
): Promise<ShowroomWriteResult> {
  const located = await locate(client, showroom);
  if (!located.ok) return located;
  const brandId = await brandIdFor(client, showroom.brand);
  const {
    rows: [before],
  } = await client.query<
    Pick<ShowroomRow, "email" | "whatsapp" | "is_active"> & { latitude: number; longitude: number }
  >(SQL_BEFORE, [showroom.id]);
  const { rows } = await client.query<
    Pick<ShowroomRow, "version" | "email_confirmed" | "whatsapp_confirmed">
  >(sql, [
    showroom.id,
    brandId,
    showroom.name,
    showroom.address,
    showroom.area,
    showroom.pincode,
    located.latitude,
    located.longitude,
    showroom.phone,
    showroom.whatsapp,
    showroom.email,
    showroom.website,
    showroom.openingHours,
    showroom.isActive,
    ...extra,
  ]);
  const version = rows[0]?.version;
  const isNew = sql === SQL_INSERT_SHOWROOM;
  if (version === undefined) {
    if (isNew) return { ok: false, reason: "exists" };
    const { rowCount } = await client.query(SQL_SHOWROOM_EXISTS, [showroom.id]);
    return { ok: false, reason: rowCount ? "changed" : "not_found" };
  }
  const { id, name, brand, area, pincode, isActive } = showroom;
  await client.query(SQL_CONTACT_ENTRIES, [id, by]);
  const contact = (["email", "whatsapp"] as const).filter(
    (channel) => showroom[channel] !== (before?.[channel] ?? null),
  );
  const shownElsewhere =
    before &&
    (before.is_active !== isActive ||
      before.latitude !== located.latitude ||
      before.longitude !== located.longitude);
  if (shownElsewhere) await announceOffersChanged(client, { showroomId: id });
  await recordActivity(client, {
    by,
    action: isNew ? "showroom.added" : "showroom.updated",
    entity: "showroom",
    entityId: id,
    // `contact`: which of these this person changed.
    details: { name, brand, area, pincode, isActive, contact },
  });
  return {
    ok: true,
    showroom: {
      ...showroom,
      latitude: located.latitude,
      longitude: located.longitude,
      version,
      emailConfirmed: rows[0]?.email_confirmed ?? false,
      whatsappConfirmed: rows[0]?.whatsapp_confirmed ?? false,
    },
  };
}

/** The showroom's coordinates: as given, or the pincode's centre. */
async function locate(
  client: PoolClient,
  showroom: ShowroomRecord,
): Promise<
  | { ok: true; latitude: number; longitude: number }
  | { ok: false; reason: "unknown_pincode" | "location_required" }
> {
  const { rows } = await client.query<{ latitude: string | null; longitude: string | null }>(
    SQL_PINCODE,
    [showroom.pincode],
  );
  const pin = rows[0];
  if (!pin) return { ok: false, reason: "unknown_pincode" };
  const latitude = showroom.latitude ?? (pin.latitude === null ? null : Number(pin.latitude));
  const longitude = showroom.longitude ?? (pin.longitude === null ? null : Number(pin.longitude));
  if (latitude === null || longitude === null) return { ok: false, reason: "location_required" };
  return { ok: true, latitude, longitude };
}

async function brandIdFor(client: PoolClient, brand: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(SQL_BRAND, [brand]);
  const id = rows[0]?.id;
  if (id === undefined) throw new Error("brand upsert returned no row");
  return id;
}

function toShowroom(row: ShowroomRow): AdminShowroom {
  return {
    id: row.id,
    brand: row.brand,
    name: row.name,
    address: row.address,
    area: row.area,
    pincode: row.pincode,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    phone: row.phone,
    whatsapp: row.whatsapp,
    email: row.email,
    website: row.website,
    openingHours: row.opening_hours,
    isActive: row.is_active,
    version: row.version,
    emailConfirmed: row.email_confirmed,
    whatsappConfirmed: row.whatsapp_confirmed,
  };
}
