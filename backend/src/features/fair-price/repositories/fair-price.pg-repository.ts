import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { basisPoints, paise } from "../../../shared/utils/money.js";
import type {
  ChargeComponent,
  ExShowroomPrice,
  FuelType,
  InsuranceBand,
  IsoDate,
  JurisdictionLevel,
  Location,
  OwnerType,
  PaymentMode,
  TaxRule,
  Variant,
  NewExShowroomPrice,
  PriceCheck,
  PublishedExShowroomPrice,
} from "../models/fair-price.model.js";
import {
  PriceVersionConflictError,
  StateNotServedError,
  VariantNotFoundError,
} from "../errors/fair-price.errors.js";
import type { FairPriceRepository } from "./fair-price.repository.js";

/** Postgres error codes this repository translates into domain errors. */
const PG_FOREIGN_KEY_VIOLATION = "23503";
const PG_EXCLUSION_VIOLATION = "23P01";

/** Shared with the admin's rule repository, so both read a place and a rule the same way. */
export const SELECT_LOCATION = `
  SELECT p.pincode, p.locality, r.code AS rto_code, r.name AS rto_name, r.district,
         s.code AS state_code, s.name AS state_name
    FROM pincodes p
    JOIN rtos r ON r.code = p.rto_code
    JOIN states s ON s.code = r.state_code`;

export const SELECT_TAX_RULE = `
  SELECT id, jurisdiction_level, jurisdiction_code, component, price_min_paise,
         price_max_paise, fuels::text[] AS fuels, owner_type, payment_mode, formula,
         rate_bps, amount_paise, priority, lower(valid_during) AS valid_from,
         upper(valid_during) AS valid_to, source_reference, notes`;

const SQL_LOCATION = `${SELECT_LOCATION} WHERE p.pincode = $1`;

const SQL_TAX_RULES = `${SELECT_TAX_RULE}
    FROM tax_rules
   WHERE valid_during @> $1::date AND withdrawn_at IS NULL
     AND ((jurisdiction_level = 'country' AND jurisdiction_code = 'IN')
       OR (jurisdiction_level = 'state' AND jurisdiction_code = $2)
       OR (jurisdiction_level = 'rto' AND jurisdiction_code = $3))
   ORDER BY component, id`;

/**
 * REPOSITORY (Postgres): implements FairPriceRepository. The only fair-price file with SQL.
 * Every query is parameterised ($1, $2…); user input never becomes part of SQL text.
 * Reads use the shared pool directly (any free connection); the one write runs in a
 * transaction on a single connection (withTransaction).
 */
export class PostgresFairPriceRepository implements FairPriceRepository {
  constructor(private readonly pool: Pool) {}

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

  publishExShowroomPrice(
    price: NewExShowroomPrice,
    check: PriceCheck,
  ): Promise<PublishedExShowroomPrice> {
    return withTransaction(this.pool, (client) => publishPrice(client, price, check));
  }
}

/** Publishes on the caller's transaction, so an import can save many prices or none. */
export async function publishPrice(
  client: PoolClient,
  price: NewExShowroomPrice,
  check: PriceCheck,
): Promise<PublishedExShowroomPrice> {
  try {
    return await replaceOpenPrice(client, price, check);
  } catch (error) {
    throw translateConstraintError(error, price.stateCode);
  }
}

async function replaceOpenPrice(
  client: PoolClient,
  price: NewExShowroomPrice,
  check: PriceCheck,
): Promise<PublishedExShowroomPrice> {
  // Serialise publishers of the same car, across every process sharing this database.
  // Locking only the open price row is not enough: a second publisher waiting on it wakes
  // after the first commits, finds that row is no longer open (its WHERE is re-checked),
  // sees no open row at all, and collides with the first one's new row. Locking the
  // variant row first makes the second publisher start only after the first has
  // committed, so it reads the new open price and is accepted or refused on the dates.
  // NO KEY UPDATE conflicts with itself but not with the KEY SHARE lock that foreign keys
  // take, so ordinary inserts referencing this variant are not blocked.
  const variant = await client.query("SELECT 1 FROM variants WHERE id = $1 FOR NO KEY UPDATE", [
    price.variantId,
  ]);
  if (variant.rowCount === 0) throw new VariantNotFoundError(price.variantId);

  // Lock the open version too: it is the row this transaction changes.
  const open = await client.query<{ id: number; amount: number; valid_from: IsoDate }>(
    `SELECT id, amount_paise AS amount, lower(valid_during) AS valid_from
           FROM ex_showroom_prices
          WHERE variant_id = $1 AND state_code = $2 AND upper_inf(valid_during)
            AND withdrawn_at IS NULL
            FOR UPDATE`,
    [price.variantId, price.stateCode],
  );
  const current = open.rows[0];
  if (current && current.valid_from >= price.effectiveFrom) {
    throw new PriceVersionConflictError(
      `The current price already starts on ${current.valid_from}. ` +
        "A new price must start after it.",
    );
  }
  check(current ? { amount: paise(current.amount), validFrom: current.valid_from } : null);
  if (current) {
    await client.query(
      `UPDATE ex_showroom_prices
              SET valid_during = daterange(lower(valid_during), $2::date)
            WHERE id = $1`,
      [current.id, price.effectiveFrom],
    );
  }

  const inserted = await client.query<{ id: number }>(
    `INSERT INTO ex_showroom_prices
           (variant_id, state_code, amount_paise, valid_during, source, source_url, created_by)
         VALUES ($1, $2, $3, daterange($4::date, NULL), $5, $6, $7)
         RETURNING id`,
    [
      price.variantId,
      price.stateCode,
      price.amount,
      price.effectiveFrom,
      price.source,
      price.sourceUrl,
      price.createdBy,
    ],
  );
  const id = inserted.rows[0]?.id;
  if (id === undefined) throw new Error("INSERT … RETURNING returned no row");
  await recordActivity(client, {
    by: price.createdBy,
    action: "price.published",
    entity: "price",
    entityId: id,
    details: {
      variantId: price.variantId,
      stateCode: price.stateCode,
      amountPaise: price.amount,
      validFrom: price.effectiveFrom,
    },
  });

  return {
    id,
    variantId: price.variantId,
    stateCode: price.stateCode,
    amount: price.amount,
    validFrom: price.effectiveFrom,
    supersededId: current?.id ?? null,
  };
}

/** Turns constraint violations that reflect a user mistake or a race into domain errors. */
function translateConstraintError(error: unknown, stateCode: string): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === PG_FOREIGN_KEY_VIOLATION) return new StateNotServedError(stateCode);
  if (code === PG_EXCLUSION_VIOLATION) {
    // Another publish for the same car and state won the race.
    return new PriceVersionConflictError("Another price was published at the same time. Retry.");
  }
  return error;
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

export type LocationRow = {
  pincode: string;
  locality: string;
  rto_code: string;
  rto_name: string;
  district: string;
  state_code: string;
  state_name: string;
};

export type TaxRuleRow = {
  id: number;
  jurisdiction_level: JurisdictionLevel;
  jurisdiction_code: string;
  component: ChargeComponent;
  price_min_paise: number;
  price_max_paise: number | null;
  fuels: FuelType[] | null;
  owner_type: OwnerType | null;
  payment_mode: PaymentMode | null;
  formula: "percent" | "fixed";
  rate_bps: number | null;
  amount_paise: number | null;
  priority: number;
  valid_from: IsoDate;
  valid_to: IsoDate | null;
  source_reference: string;
  notes: string | null;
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

export function toLocation(row: LocationRow): Location {
  return {
    pincode: row.pincode,
    locality: row.locality,
    rtoCode: row.rto_code,
    rtoName: row.rto_name,
    district: row.district,
    stateCode: row.state_code,
    stateName: row.state_name,
  };
}

export function toTaxRule(row: TaxRuleRow): TaxRule {
  // The table's CHECK constraint guarantees exactly one of rate_bps / amount_paise is set.
  const charge =
    row.formula === "percent"
      ? { kind: "percent" as const, rate: basisPoints(row.rate_bps ?? Number.NaN) }
      : { kind: "fixed" as const, amount: paise(row.amount_paise ?? Number.NaN) };

  return {
    id: row.id,
    jurisdiction: { level: row.jurisdiction_level, code: row.jurisdiction_code },
    component: row.component,
    conditions: {
      priceMin: paise(row.price_min_paise),
      priceMax: row.price_max_paise === null ? null : paise(row.price_max_paise),
      fuels: row.fuels,
      ownerType: row.owner_type,
      paymentMode: row.payment_mode,
    },
    charge,
    priority: row.priority,
    validFrom: row.valid_from,
    validTo: row.valid_to,
    sourceReference: row.source_reference,
    notes: row.notes,
  };
}

// Composed once, at load time, from constants only; never from request data.
const SQL_ACTIVE_VARIANTS = `${SELECT_VARIANT} WHERE v.is_active ORDER BY b.name, m.name, v.name`;
const SQL_ACTIVE_VARIANT_BY_ID = `${SELECT_VARIANT} WHERE v.id = $1 AND v.is_active`;
