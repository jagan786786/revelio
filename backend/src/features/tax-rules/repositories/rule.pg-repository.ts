import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { RecordNotFoundError } from "../../../shared/domain/admin-entry.js";
import { paise } from "../../../shared/utils/money.js";
import type {
  IsoDate,
  Location,
  RuleProblemFinder,
  TaxRule,
  Variant,
} from "../../../shared/domain/pricing.js";
import { RuleVersionError } from "../../../shared/domain/pricing.errors.js";
import { SQL_INSERT_BAND } from "../../../shared/database/insurance-band.js";
import {
  SELECT_LOCATION,
  SELECT_TAX_RULE,
  toLocation,
  toTaxRule,
  type LocationRow,
  type TaxRuleRow,
} from "../../../shared/database/pricing-rows.js";
import {
  findRuleGaps,
  SQL_LOCK_RULES,
  type RuleGap,
} from "../../../shared/database/rule-coverage.js";
import { todayInIndia } from "../../../shared/utils/time.js";
import { RuleGapError, RuleOverlapError } from "../errors/rule.errors.js";
import type {
  RuleRepository,
  RuleVersion,
  NewRule,
  NewRuleVersion,
  NewState,
} from "./rule.repository.js";

const SQL_RULES = `${SELECT_TAX_RULE},
         replaces_id, added_by_admin, issuing_authority, reviewed_by, reviewed_at,
         EXISTS (SELECT 1 FROM tax_rules n WHERE n.replaces_id = t.id AND n.withdrawn_at IS NULL)
           AS replaced
    FROM tax_rules t
   WHERE withdrawn_at IS NULL AND (upper_inf(valid_during) OR upper(valid_during) > $1::date)
   ORDER BY jurisdiction_code, component, price_min_paise, lower(valid_during), id`;

const SQL_RULE = `${SELECT_TAX_RULE} FROM tax_rules t WHERE id = $1 AND withdrawn_at IS NULL`;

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
     source_reference, notes, replaces_id, replaced_until, issuing_authority)
  SELECT jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise, fuels,
         owner_type, payment_mode, $2::rule_formula, $3, $4, priority,
         daterange($5::date, $6::date), $7, $8, id, $9::date, $10
    FROM tax_rules WHERE id = $1
  RETURNING id`;

// An exception goes above every rule it could meet; anything else has the normal priority, 0.
const SQL_ADD_RULE = `
  INSERT INTO tax_rules
    (jurisdiction_level, jurisdiction_code, component, price_min_paise, price_max_paise, fuels,
     owner_type, payment_mode, formula, rate_bps, amount_paise, priority, valid_during,
     source_reference, notes, added_by_admin, issuing_authority)
  VALUES ($1::jurisdiction_level, $2, $3::charge_component, $4, $5, $6::fuel_type[],
          $7::owner_type, $8::payment_mode, $9::rule_formula, $10, $11,
          CASE WHEN $12::boolean THEN
            (SELECT coalesce(max(priority), 0) + 10 FROM tax_rules
              WHERE jurisdiction_level = $1::jurisdiction_level AND jurisdiction_code = $2
                AND component = $3::charge_component AND withdrawn_at IS NULL)
          ELSE 0 END,
          daterange($13::date, $14::date), $15, $16, true, $17)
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

const SQL_LOCK_STATE_WITHOUT_BAND = `
  SELECT 1 FROM states s
   WHERE s.code = $1 AND NOT EXISTS (
     SELECT 1 FROM insurance_bands b WHERE b.state_code = s.code AND b.withdrawn_at IS NULL)
     FOR NO KEY UPDATE`;

const SQL_WITHDRAW_RULE = `UPDATE tax_rules SET withdrawn_at = now() WHERE id = $1`;

const SQL_REVIEW_RULE = `
  UPDATE tax_rules SET issuing_authority = $2, reviewed_by = $3, reviewed_at = now() WHERE id = $1`;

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
  constructor(
    private readonly pool: Pool,
    /** Says which buyers of a car a set of rules couldn't price (the pricing engine). */
    private readonly findProblems: RuleProblemFinder,
  ) {}

  async listRules(today: IsoDate): Promise<RuleVersion[]> {
    const { rows } = await this.pool.query<
      TaxRuleRow & {
        replaces_id: number | null;
        replaced: boolean;
        added_by_admin: boolean;
        issuing_authority: string | null;
        reviewed_by: string | null;
        reviewed_at: Date | null;
      }
    >(SQL_RULES, [today]);
    return rows.map((row) => ({
      ...toTaxRule(row),
      replacesId: row.replaces_id,
      replaced: row.replaced,
      added: row.added_by_admin,
      issuingAuthority: row.issuing_authority,
      reviewedBy: row.reviewed_by,
      reviewedAt: row.reviewed_at,
    }));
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
      const dates = [version.effectiveFrom, effectiveUntil];
      const before = await this.gapsOn(client, dates);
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
        version.issuingAuthority,
      ]);
      const newId = idOf(rows);
      await assertNoClash(client, newId);
      await this.assertNoNewGap(client, dates, before);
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
        rule.issuingAuthority,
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
      const added = await client.query(SQL_ADD_STATE, [code, name]);
      if (!added.rowCount) {
        // Buyers can choose a state (npm run db:migrate loads them) before it has any rates.
        const waiting = await client.query(SQL_LOCK_STATE_WITHOUT_BAND, [code]);
        if (!waiting.rowCount) throw new RuleVersionError(`We already have ${name} or ${code}.`);
      }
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
      const dates = [current.valid_from, todayInIndia(new Date()), current.valid_until];
      const before = await this.gapsOn(client, dates);
      await client.query(SQL_WITHDRAW_RULE, [id]);
      if (reopenedId !== null) {
        await client.query(SQL_END_RULE, [reopenedId, current.replaced_until]);
        await assertNoClash(client, reopenedId);
      }
      await this.assertNoNewGap(client, dates, before);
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

  /** Someone compared the rule with what the authority published. */
  reviewRule(id: number, issuingAuthority: string, by: string): Promise<{ id: number }> {
    return withTransaction(this.pool, async (client) => {
      const { component } = await lockRule(client, id);
      await client.query(SQL_REVIEW_RULE, [id, issuingAuthority, by]);
      await recordActivity(client, {
        by,
        action: "tax_rule.reviewed",
        entity: "tax_rule",
        entityId: id,
        details: { component, issuingAuthority },
      });
      return { id };
    });
  }

  findGaps(asOf: IsoDate): Promise<RuleGap[]> {
    return findRuleGaps(this.pool, this.findProblems, asOf);
  }

  private async gapsOn(client: PoolClient, dates: (IsoDate | null)[]): Promise<RuleGap[]> {
    const gaps: RuleGap[] = [];
    for (const date of new Set(dates)) {
      if (date !== null) gaps.push(...(await findRuleGaps(client, this.findProblems, date)));
    }
    return gaps;
  }

  /** A gap that was there already doesn't stop someone fixing another one. */
  private async assertNoNewGap(client: PoolClient, dates: (IsoDate | null)[], before: RuleGap[]) {
    const known = new Set(before.map(gapKey));
    const added = (await this.gapsOn(client, dates)).find((gap) => !known.has(gapKey(gap)));
    if (!added) return;
    throw new RuleGapError(
      `This would leave the ${added.name} without a price from ${added.asOf}. ${added.problem}`,
    );
  }
}

const gapKey = (gap: RuleGap) => [gap.variantId, gap.stateCode, gap.asOf, gap.problem].join("|");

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
