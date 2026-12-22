/**
 * REPOSITORY (Postgres): catalogue writes. Every value is a bound parameter. Each write is
 * one transaction; uniqueness is left to the database (primary key / unique constraints), so
 * two admins creating the same showroom at once get one row and one 409. A refused write is
 * rolled back whole, so a mistyped brand or model isn't left behind by a save that failed.
 */
import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";
import type { AdminShowroom, NewVariant, ShowroomRecord } from "../models/catalogue.model.js";
import type { CatalogueRepository, ShowroomWriteResult } from "./catalogue.repository.js";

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
};

const SQL_LIST = `
  SELECT s.id, b.name AS brand, s.name, s.address, s.area, s.pincode, s.latitude, s.longitude,
         s.phone, s.whatsapp, s.email, s.website, s.opening_hours, s.is_active
    FROM showrooms s JOIN brands b ON b.id = s.brand_id
   ORDER BY b.name, s.name`;

const SQL_PINCODE = `SELECT latitude, longitude FROM pincodes WHERE pincode = $1`;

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
  RETURNING id`;

const SQL_UPDATE_SHOWROOM = `
  UPDATE showrooms
     SET brand_id = $2, name = $3, address = $4, area = $5, pincode = $6, latitude = $7,
         longitude = $8, phone = $9, whatsapp = $10, email = $11, website = $12,
         opening_hours = $13, is_active = $14
   WHERE id = $1
  RETURNING id`;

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
  constructor(private readonly pool: Pool) {}

  async listShowrooms(): Promise<AdminShowroom[]> {
    const { rows } = await this.pool.query<ShowroomRow>(SQL_LIST);
    return rows.map(toShowroom);
  }

  createShowroom(showroom: ShowroomRecord): Promise<ShowroomWriteResult> {
    return this.writeShowroom(showroom, SQL_INSERT_SHOWROOM, "exists");
  }

  replaceShowroom(showroom: ShowroomRecord): Promise<ShowroomWriteResult> {
    return this.writeShowroom(showroom, SQL_UPDATE_SHOWROOM, "not_found");
  }

  async createVariant(variant: NewVariant): Promise<boolean> {
    const insert = async (client: PoolClient) => {
      const brandId = await brandIdFor(client, variant.brand);
      const { rows } = await client.query(SQL_INSERT_VARIANT, [
        variant.id,
        brandId,
        variant.model,
        variant.name,
        variant.fuel,
        variant.transmission,
      ]);
      return rows.length === 1;
    };
    return withTransaction(this.pool, insert, (created) => created);
  }

  private writeShowroom(
    showroom: ShowroomRecord,
    sql: string,
    noRow: "exists" | "not_found",
  ): Promise<ShowroomWriteResult> {
    const write = async (client: PoolClient): Promise<ShowroomWriteResult> => {
      const located = await locate(client, showroom);
      if (!located.ok) return located;
      const brandId = await brandIdFor(client, showroom.brand);
      const { rows } = await client.query(sql, [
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
      ]);
      if (rows.length === 0) return { ok: false, reason: noRow };
      return {
        ok: true,
        showroom: { ...showroom, latitude: located.latitude, longitude: located.longitude },
      };
    };
    return withTransaction(this.pool, write, (result) => result.ok);
  }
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
  };
}
