import type { Pool } from "pg";
import { CAR_PHOTO, firstCarPhoto } from "../../../shared/database/car-photos.js";
import { CAR_DETAILS } from "../../../shared/database/car-details.js";
import type { CarPhoto } from "../../../shared/domain/car-photo.js";
import type { CarDetails } from "../../../shared/domain/car-details.js";
import { basisPoints, paise } from "../../../shared/utils/money.js";
import type {
  ExShowroomPrice,
  FuelType,
  InsuranceBand,
  IsoDate,
  Location,
  TaxRule,
  Variant,
} from "../models/fair-price.model.js";
import type { FairPriceRepository } from "./fair-price.repository.js";
import {
  SELECT_LOCATION,
  SELECT_TAX_RULE,
  toLocation,
  toTaxRule,
  type LocationRow,
  type TaxRuleRow,
} from "../../../shared/database/pricing-rows.js";

const SQL_CAR_DETAILS = `SELECT d.variant_id AS id, ${CAR_DETAILS} AS details FROM car_details d`;
const SQL_CAR_PHOTOS = `
  SELECT v.id, ${CAR_PHOTO} AS photo FROM variants v JOIN ${firstCarPhoto("v.model_id")}
   WHERE v.is_active`;
const SQL_LOCATION = `${SELECT_LOCATION} WHERE p.pincode = $1`;

const SQL_TAX_RULES = `${SELECT_TAX_RULE}
    FROM tax_rules
   WHERE valid_during @> $1::date AND withdrawn_at IS NULL
     AND ((jurisdiction_level = 'country' AND jurisdiction_code = 'IN')
       OR (jurisdiction_level = 'state' AND jurisdiction_code = $2)
       -- Without an RTO, those of every RTO in the state: the engine refuses to guess between them.
       OR (jurisdiction_level = 'rto' AND jurisdiction_code LIKE coalesce($3, $2 || '-%')))
   ORDER BY component, id`;

/**
 * REPOSITORY (Postgres): implements FairPriceRepository. The only fair-price file with SQL.
 * Every query is parameterised ($1, $2…); user input never becomes part of SQL text.
 * Reads use the shared pool directly (any free connection); the one write runs in a
 * transaction on a single connection (withTransaction).
 */
export class PostgresFairPriceRepository implements FairPriceRepository {
  /** A pool, or one connection when everything must come from one snapshot. */
  constructor(private readonly pool: Pick<Pool, "query">) {}

  async listActiveVariants(): Promise<Variant[]> {
    const { rows } = await this.pool.query<VariantRow>(SQL_ACTIVE_VARIANTS);
    return rows.map(toVariant);
  }

  async findActiveVariant(variantId: string): Promise<Variant | null> {
    const { rows } = await this.pool.query<VariantRow>(SQL_ACTIVE_VARIANT_BY_ID, [variantId]);
    return rows[0] ? toVariant(rows[0]) : null;
  }

  async findLocation(pincode: string): Promise<Location | null> {
    const { rows } = await this.pool.query<LocationRow>(SQL_LOCATION, [pincode]);
    return rows[0] ? toLocation(rows[0]) : null;
  }

  async findExShowroomPrice(
    variantId: string,
    stateCode: string,
    asOf: IsoDate,
  ): Promise<ExShowroomPrice | null> {
    const { rows } = await this.pool.query<{
      amount_paise: number;
      source: string;
      valid_from: IsoDate;
    }>(
      `SELECT amount_paise, source, lower(valid_during) AS valid_from
         FROM ex_showroom_prices
        WHERE variant_id = $1 AND state_code = $2 AND valid_during @> $3::date
          AND withdrawn_at IS NULL`,
      [variantId, stateCode, asOf],
    );
    const row = rows[0];
    return row
      ? { amount: paise(row.amount_paise), source: row.source, validFrom: row.valid_from }
      : null;
  }

  async listCarPhotos(): Promise<Map<string, CarPhoto>> {
    const { rows } = await this.pool.query<{ id: string; photo: CarPhoto }>(SQL_CAR_PHOTOS);
    return new Map(rows.map(({ id, photo }) => [id, photo]));
  }

  async listCarDetails(): Promise<Map<string, CarDetails>> {
    const { rows } = await this.pool.query<{ id: string; details: CarDetails }>(SQL_CAR_DETAILS);
    return new Map(rows.map(({ id, details }) => [id, details]));
  }

  async listExShowroomPrices(
    stateCode: string,
    asOf: IsoDate,
  ): Promise<Map<string, ExShowroomPrice>> {
    const { rows } = await this.pool.query<{
      variant_id: string;
      amount_paise: number;
      source: string;
      valid_from: IsoDate;
    }>(
      `SELECT x.variant_id, x.amount_paise, x.source, lower(x.valid_during) AS valid_from
         FROM ex_showroom_prices x JOIN variants v ON v.id = x.variant_id AND v.is_active
        WHERE x.state_code = $1 AND x.valid_during @> $2::date AND x.withdrawn_at IS NULL`,
      [stateCode, asOf],
    );
    return new Map(
      rows.map((row) => [
        row.variant_id,
        { amount: paise(row.amount_paise), source: row.source, validFrom: row.valid_from },
      ]),
    );
  }

  async listTaxRules(
    location: Pick<Location, "stateCode" | "rtoCode">,
    asOf: IsoDate,
  ): Promise<TaxRule[]> {
    const { rows } = await this.pool.query<TaxRuleRow>(SQL_TAX_RULES, [
      asOf,
      location.stateCode,
      location.rtoCode,
    ]);
    return rows.map(toTaxRule);
  }

  async findInsuranceBand(stateCode: string, asOf: IsoDate): Promise<InsuranceBand | null> {
    const { rows } = await this.pool.query<{ low_bps: number; high_bps: number; source: string }>(
      `SELECT low_bps, high_bps, source
         FROM insurance_bands
        WHERE state_code = $1 AND valid_during @> $2::date AND withdrawn_at IS NULL`,
      [stateCode, asOf],
    );
    const row = rows[0];
    return row
      ? { low: basisPoints(row.low_bps), high: basisPoints(row.high_bps), source: row.source }
      : null;
  }
}
const SELECT_VARIANT = `
  SELECT v.id, b.name AS brand, m.name AS model, v.name, v.fuel, v.transmission
    FROM variants v
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id`;

type VariantRow = {
  id: string;
  brand: string;
  model: string;
  name: string;
  fuel: FuelType;
  transmission: Variant["transmission"];
};

function toVariant(row: VariantRow): Variant {
  return {
    id: row.id,
    brand: row.brand,
    model: row.model,
    name: row.name,
    fuel: row.fuel,
    transmission: row.transmission,
  };
}

const SQL_ACTIVE_VARIANTS = `${SELECT_VARIANT} WHERE v.is_active ORDER BY b.name, m.name, v.name`;
const SQL_ACTIVE_VARIANT_BY_ID = `${SELECT_VARIANT} WHERE v.id = $1 AND v.is_active`;
