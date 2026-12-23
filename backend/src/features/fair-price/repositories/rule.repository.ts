/**
 * REPOSITORY (interface + Postgres): tax rules and insurance ranges as versions. A rule is
 * never edited: a new version takes over on its date, for the same place, charge and
 * conditions. Undoing the latest version gives its dates back to the one before.
 *
 * Two rules of the same priority must never both fit one buyer (the engine refuses to guess),
 * so every write ends by checking that, under a lock that lets one write run at a time.
 */
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import { paise, type BasisPoints, type Paise } from "../../../shared/utils/money.js";
import { RuleOverlapError, RuleVersionError } from "../errors/fair-price.errors.js";
import type {
  ChargeComponent,
  IsoDate,
  Location,
  RuleCharge,
  TaxRule,
  Variant,
} from "../models/fair-price.model.js";
import {
  SELECT_LOCATION,
  SELECT_TAX_RULE,
  toLocation,
  toTaxRule,
  type LocationRow,
  type TaxRuleRow,
} from "./fair-price.pg-repository.js";

export type RuleVersion = TaxRule & {
  /** The version this one took over from; null = part of the original rules. */
  replacesId: number | null;
  /** True when a newer version has taken over (now or on a coming date). */
  replaced: boolean;
  /** Added on the admin page rather than shipped with the app. */
  added: boolean;
};

export type NewRule = {
  jurisdiction: TaxRule["jurisdiction"];
  component: ChargeComponent;
  conditions: TaxRule["conditions"];
  charge: RuleCharge;
  effectiveFrom: IsoDate;
  effectiveUntil: IsoDate | null;
  sourceReference: string;
  notes: string | null;
  /** Wins over the usual rules it overlaps, like a waiver. */
  isException: boolean;
  by: string;
};

export type NewState = {
  code: string;
  name: string;
  /** Buyers can't be priced without one. */
  insurance: { low: BasisPoints; high: BasisPoints; source: string };
  validFrom: IsoDate;
  by: string;
};

export type InsuranceVersion = {
  id: number;
  stateCode: string;
  low: number;
  high: number;
  validFrom: IsoDate;
  validUntil: IsoDate | null;
  source: string;
};

export type NewRuleVersion = {
  charge: RuleCharge;
  effectiveFrom: IsoDate;
  /** First day it no longer applies; null = never ends; undefined = as the one it replaces. */
  effectiveUntil?: IsoDate | null | undefined;
  sourceReference: string;
  notes: string | null;
  by: string;
};

export type NewInsuranceBand = {
  stateCode: string;
  low: BasisPoints;
  high: BasisPoints;
  effectiveFrom: IsoDate;
  source: string;
  by: string;
};

export interface RuleRepository {
  /** Rules in force on `today` or later. */
  listRules(today: IsoDate): Promise<RuleVersion[]>;
  listInsurance(today: IsoDate): Promise<InsuranceVersion[]>;
  findRule(id: number): Promise<TaxRule | null>;
  /** A place where the rule applies, to try it on; null if we cover none yet. */
  placeFor(rule: TaxRule): Promise<Location | null>;
  /** Every car with a price in the state on that date. */
  listPricedCars(
    stateCode: string,
    asOf: IsoDate,
    limit: number,
  ): Promise<{ variant: Variant; amount: Paise; source: string }[]>;
  replaceRule(id: number, version: NewRuleVersion): Promise<{ id: number }>;
  addRule(rule: NewRule): Promise<{ id: number }>;
  /** `reopenedId` is null for a rule that was added: nothing came before it. */
  undoRule(id: number, by: string): Promise<{ reopenedId: number | null }>;
  addState(state: NewState): Promise<{ code: string }>;
  replaceInsurance(band: NewInsuranceBand): Promise<{ id: number }>;
  undoInsurance(id: number, by: string): Promise<{ reopenedId: number }>;
}

const SQL_RULES = `${SELECT_TAX_RULE},
         replaces_id, added_by_admin,
         EXISTS (SELECT 1 FROM tax_rules n WHERE n.replaces_id = t.id AND n.withdrawn_at IS NULL)
           AS replaced
    FROM tax_rules t
   WHERE withdrawn_at IS NULL AND (upper_inf(valid_during) OR upper(valid_during) > $1::date)
   ORDER BY jurisdiction_code, component, price_min_paise, lower(valid_during), id`;

const SQL_RULE = `${SELECT_TAX_RULE} FROM tax_rules t WHERE id = $1 AND withdrawn_at IS NULL`;

const SQL_INSURANCE = `
  SELECT id, state_code::text AS "stateCode", low_bps AS low, high_bps AS high,
         lower(valid_during) AS "validFrom", upper(valid_during) AS "validUntil", source
    FROM insurance_bands
   WHERE withdrawn_at IS NULL AND (upper_inf(valid_during) OR upper(valid_during) > $1::date)
   ORDER BY state_code, lower(valid_during)`;

const SQL_PLACE = `${SELECT_LOCATION}
   WHERE $1 = 'country' OR ($1 = 'state' AND s.code = $2) OR ($1 = 'rto' AND r.code = $2)
   ORDER BY p.pincode LIMIT 1`;

const SQL_PRICED_CARS = `
  SELECT v.id, b.name AS brand, m.name AS model, v.name, v.fuel, v.transmission,
         p.amount_paise, p.source
    FROM ex_showroom_prices p
    JOIN variants v ON v.id = p.variant_id AND v.is_active
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE p.state_code = $1 AND p.valid_during @> $2::date AND p.withdrawn_at IS NULL
   ORDER BY p.amount_paise, v.id
   LIMIT $3`;

const SQL_LOCK_RULE = `
  SELECT lower(valid_during) AS valid_from, upper(valid_during) AS valid_until, replaces_id,
         replaced_until, component, added_by_admin,
         EXISTS (SELECT 1 FROM tax_rules n WHERE n.replaces_id = t.id AND n.withdrawn_at IS NULL)
           AS replaced
    FROM tax_rules t WHERE id = $1 AND withdrawn_at IS NULL FOR UPDATE OF t`;

const SQL_END_RULE = `
  UPDATE tax_rules SET valid_during = daterange(lower(valid_during), $2::date) WHERE id = $1`;

// Everything but the charge and the source is copied, so the engine picks it in the same cases.
const SQL_INSERT_RULE = `
  INSERT INTO tax_rules
    (jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise, fuels,
     owner_type, payment_mode, formula, rate_bps, amount_paise, priority, valid_during,
     source_reference, notes, replaces_id, replaced_until)
  SELECT jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise, fuels,
         owner_type, payment_mode, $2::rule_formula, $3, $4, priority,
         daterange($5::date, $6::date), $7, $8, id, $9::date
    FROM tax_rules WHERE id = $1
  RETURNING id`;

const SQL_LOCK_RULES = `SELECT pg_advisory_xact_lock(hashtext('tax_rules'))`;

// An exception goes above every rule it could meet; anything else has the normal priority, 0.
const SQL_ADD_RULE = `
  INSERT INTO tax_rules
    (jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise, fuels,
     owner_type, payment_mode, formula, rate_bps, amount_paise, priority, valid_during,
     source_reference, notes, added_by_admin)
  VALUES ($1::jurisdiction_level, $2, $3::charge_component, $4, $5, $6::fuel_type[],
          $7::owner_type, $8::payment_mode, $9::rule_formula, $10, $11,
          CASE WHEN $12::boolean THEN
            (SELECT coalesce(max(priority), 0) + 10 FROM tax_rules
              WHERE jurisdiction_level = $1::jurisdiction_level AND jurisdiction_code = $2
                AND component = $3::charge_component AND withdrawn_at IS NULL)
          ELSE 0 END,
          daterange($13::date, $14::date), $15, $16, true)
  RETURNING id`;

const SQL_PLACE_EXISTS = `
  SELECT 1 WHERE $1 = 'country' AND $2 = 'IN'
   UNION ALL SELECT 1 FROM states WHERE $1 = 'state' AND code = $2
   UNION ALL SELECT 1 FROM rtos WHERE $1 = 'rto' AND code = $2`;

/** A live rule of the same priority that some buyer could meet together with rule $1. */
const SQL_CLASH = `
  SELECT o.source_reference, o.notes, lower(o.valid_during) AS valid_from FROM tax_rules o
    JOIN tax_rules n ON n.id = $1
   WHERE o.id <> n.id AND o.withdrawn_at IS NULL AND n.withdrawn_at IS NULL
     AND o.component = n.component AND o.priority = n.priority
     AND o.jurisdiction_level = n.jurisdiction_level
     AND o.jurisdiction_code = n.jurisdiction_code
     AND o.valid_during && n.valid_during
     AND int8range(o.price_min_paise, o.price_max_paise)
         && int8range(n.price_min_paise, n.price_max_paise)
     AND (o.fuels IS NULL OR n.fuels IS NULL OR o.fuels && n.fuels)
     AND (o.owner_type IS NULL OR n.owner_type IS NULL OR o.owner_type = n.owner_type)
     AND (o.payment_mode IS NULL OR n.payment_mode IS NULL OR o.payment_mode = n.payment_mode)
   LIMIT 1`;

const SQL_ADD_STATE = `
  INSERT INTO states (code, name) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING code`;

const SQL_WITHDRAW_RULE = `UPDATE tax_rules SET withdrawn_at = now() WHERE id = $1`;

const SQL_LOCK_STATE = `SELECT 1 FROM states WHERE code = $1 FOR NO KEY UPDATE`;

const SQL_OPEN_BAND = `
  SELECT id, lower(valid_during) AS valid_from FROM insurance_bands
   WHERE state_code = $1 AND withdrawn_at IS NULL AND upper_inf(valid_during)`;

const SQL_END_BAND = `
  UPDATE insurance_bands SET valid_during = daterange(lower(valid_during), $2::date) WHERE id = $1`;

const SQL_INSERT_BAND = `
  INSERT INTO insurance_bands (state_code, low_bps, high_bps, valid_during, source)
  VALUES ($1, $2, $3, daterange($4::date, NULL), $5)
  RETURNING id`;

const SQL_BAND_STATE = `
  SELECT state_code::text AS state_code FROM insurance_bands WHERE id = $1 AND withdrawn_at IS NULL`;

const SQL_BAND_BEFORE = `
  SELECT p.id FROM insurance_bands p
    JOIN insurance_bands w ON w.id = $1 AND upper_inf(w.valid_during) AND w.withdrawn_at IS NULL
   WHERE p.state_code = w.state_code AND p.withdrawn_at IS NULL
     AND upper(p.valid_during) = lower(w.valid_during)`;

const SQL_WITHDRAW_BAND = `UPDATE insurance_bands SET withdrawn_at = now() WHERE id = $1`;

type LockedRule = {
  valid_from: IsoDate;
  valid_until: IsoDate | null;
  replaces_id: number | null;
  replaced_until: IsoDate | null;
  component: string;
  added_by_admin: boolean;
  replaced: boolean;
};

export class PostgresRuleRepository implements RuleRepository {
  constructor(private readonly pool: Pool) {}

  async listRules(today: IsoDate): Promise<RuleVersion[]> {
    const { rows } = await this.pool.query<
      TaxRuleRow & { replaces_id: number | null; replaced: boolean; added_by_admin: boolean }
    >(SQL_RULES, [today]);
    return rows.map((row) => ({
      ...toTaxRule(row),
      replacesId: row.replaces_id,
      replaced: row.replaced,
      added: row.added_by_admin,
    }));
  }

  async listInsurance(today: IsoDate): Promise<InsuranceVersion[]> {
    const { rows } = await this.pool.query<InsuranceVersion>(SQL_INSURANCE, [today]);
    return rows;
  }

  async findRule(id: number): Promise<TaxRule | null> {
    const { rows } = await this.pool.query<TaxRuleRow>(SQL_RULE, [id]);
    return rows[0] ? toTaxRule(rows[0]) : null;
  }

  async placeFor({ jurisdiction }: TaxRule): Promise<Location | null> {
    const { rows } = await this.pool.query<LocationRow>(SQL_PLACE, [
      jurisdiction.level,
      jurisdiction.code,
    ]);
    return rows[0] ? toLocation(rows[0]) : null;
  }

  async listPricedCars(stateCode: string, asOf: IsoDate, limit: number) {
    const { rows } = await this.pool.query<Variant & { amount_paise: number; source: string }>(
      SQL_PRICED_CARS,
      [stateCode, asOf, limit],
    );
    return rows.map(({ amount_paise, source, ...variant }) => ({
      variant,
      amount: paise(amount_paise),
      source,
    }));
  }

  replaceRule(id: number, version: NewRuleVersion): Promise<{ id: number }> {
    return withTransaction(this.pool, async (client) => {
      await client.query(SQL_LOCK_RULES);
      const current = await lockRule(client, id);
      if (current.replaced) {
        throw new RuleVersionError("A newer version already takes over from this rule. Reload.");
      }
      if (version.effectiveFrom <= current.valid_from) {
        throw new RuleVersionError(`The new version must start after ${current.valid_from}.`);
      }
      if (current.valid_until !== null && version.effectiveFrom >= current.valid_until) {
        throw new RuleVersionError(`This rule ends on ${current.valid_until}, before that date.`);
      }
      const { charge, effectiveUntil = current.valid_until } = version;
      if (effectiveUntil !== null && effectiveUntil <= version.effectiveFrom) {
        throw new RuleVersionError("The end date must be after the start date.");
      }
      await client.query(SQL_END_RULE, [id, version.effectiveFrom]);
      const { rows } = await client.query<{ id: number }>(SQL_INSERT_RULE, [
        id,
        charge.kind,
        charge.kind === "percent" ? charge.rate : null,
        charge.kind === "fixed" ? charge.amount : null,
        version.effectiveFrom,
        effectiveUntil,
        version.sourceReference,
        version.notes,
        current.valid_until,
      ]);
      const newId = idOf(rows);
      await assertNoClash(client, newId);
      await recordActivity(client, {
        by: version.by,
        action: "tax_rule.replaced",
        entity: "tax_rule",
        entityId: newId,
        details: {
          component: current.component,
          replacesId: id,
          charge,
          validFrom: version.effectiveFrom,
          validUntil: effectiveUntil,
          source: version.sourceReference,
        },
      });
      return { id: newId };
    });
  }

  addRule(rule: NewRule): Promise<{ id: number }> {
    return withTransaction(this.pool, async (client) => {
      const { jurisdiction, conditions, charge, effectiveFrom, effectiveUntil } = rule;
      const place = await client.query(SQL_PLACE_EXISTS, [jurisdiction.level, jurisdiction.code]);
      if (!place.rowCount) throw new RecordNotFoundError(jurisdiction.level, jurisdiction.code);
      await client.query(SQL_LOCK_RULES);
      const { rows } = await client.query<{ id: number }>(SQL_ADD_RULE, [
        jurisdiction.level,
        jurisdiction.code,
        rule.component,
        conditions.priceMin,
        conditions.priceMax,
        conditions.fuels,
        conditions.ownerType,
        conditions.paymentMode,
        charge.kind,
        charge.kind === "percent" ? charge.rate : null,
        charge.kind === "fixed" ? charge.amount : null,
        rule.isException,
        effectiveFrom,
        effectiveUntil,
        rule.sourceReference,
        rule.notes,
      ]);
      const id = idOf(rows);
      await assertNoClash(client, id);
      await recordActivity(client, {
        by: rule.by,
        action: "tax_rule.added",
        entity: "tax_rule",
        entityId: id,
        details: {
          component: rule.component,
          jurisdiction: jurisdiction.code,
          conditions,
          charge,
          validFrom: effectiveFrom,
          validUntil: effectiveUntil,
          source: rule.sourceReference,
        },
      });
      return { id };
    });
  }

  addState(state: NewState): Promise<{ code: string }> {
    return withTransaction(this.pool, async (client) => {
      const { code, name, insurance, validFrom, by } = state;
      const { rowCount } = await client.query(SQL_ADD_STATE, [code, name]);
      if (!rowCount) throw new RuleVersionError(`We already have ${name} or ${code}.`);
      const { low, high, source } = insurance;
      await client.query(SQL_INSERT_BAND, [code, low, high, validFrom, source]);
      await recordActivity(client, {
        by,
        action: "area.state_added",
        entity: "area",
        entityId: code,
        details: { name, insurance },
      });
      return { code };
    });
  }

  undoRule(id: number, by: string): Promise<{ reopenedId: number | null }> {
    return withTransaction(this.pool, async (client) => {
      await client.query(SQL_LOCK_RULES);
      const current = await lockRule(client, id);
      const reopenedId = current.replaces_id;
      if (reopenedId === null && !current.added_by_admin) {
        throw new RuleVersionError("This is the original rule: there is nothing before it.");
      }
      if (current.replaced) {
        throw new RuleVersionError("Undo the newer version of this rule first.");
      }
      await client.query(SQL_WITHDRAW_RULE, [id]);
      if (reopenedId !== null) {
        await client.query(SQL_END_RULE, [reopenedId, current.replaced_until]);
        await assertNoClash(client, reopenedId);
      }
      await recordActivity(client, {
        by,
        action: "tax_rule.undone",
        entity: "tax_rule",
        entityId: id,
        details: { component: current.component, reopenedId },
      });
      return { reopenedId };
    });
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

async function assertNoClash(client: PoolClient, id: number): Promise<void> {
  const { rows } = await client.query<{
    source_reference: string;
    notes: string | null;
    valid_from: IsoDate;
  }>(SQL_CLASH, [id]);
  const other = rows[0];
  if (!other) return;
  const name = [other.notes, other.source_reference].filter(Boolean).join(", ");
  throw new RuleOverlapError(
    `Another rule already covers some of these cars and dates (${name}, from ` +
      `${other.valid_from}). Change that rule, or mark this one as an exception that wins.`,
  );
}

async function lockRule(client: PoolClient, id: number): Promise<LockedRule> {
  const { rows } = await client.query<LockedRule>(SQL_LOCK_RULE, [id]);
  if (!rows[0]) throw new RecordNotFoundError("tax rule", id);
  return rows[0];
}

function idOf(rows: { id: number }[]): number {
  const id = rows[0]?.id;
  if (id === undefined) throw new Error("INSERT … RETURNING returned no row");
  return id;
}
