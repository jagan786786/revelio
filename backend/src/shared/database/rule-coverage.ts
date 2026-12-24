/**
 * Tax rules and the cars they have to price, kept in step. Publishing a price and changing a rule
 * are done by different people on different pages, and either can leave some buyers with an error
 * instead of a price. Both therefore take this lock and check before they commit:
 * - prices (any number at once) share it, and check the one car they change;
 * - a rule change takes it alone, and checks every car (tax-rules/repositories).
 */
import type { PoolClient } from "pg";
import { RulesIncompleteError } from "../domain/pricing.errors.js";
import type { IsoDate, RuleCheckInput, RuleProblemFinder, Variant } from "../domain/pricing.js";
import { paise } from "../utils/money.js";
import { SELECT_TAX_RULE, toTaxRule, type TaxRuleRow } from "./pricing-rows.js";

export const SQL_LOCK_RULES = `SELECT pg_advisory_xact_lock(hashtext('tax_rules'))`;
/** Keeps rule changes out until the caller's transaction ends; other prices are welcome. */
export const SQL_SHARE_RULES = `SELECT pg_advisory_xact_lock_shared(hashtext('tax_rules'))`;

// Every car offered with a price on $1 (in $2 / car $3, or all), with its place.
const SQL_PRICED_CARS = `
  SELECT v.id, b.name AS brand, m.name AS model, v.name, v.fuel, v.transmission,
         p.amount_paise, s.code::text AS state_code, s.name AS state_name
    FROM ex_showroom_prices p
    JOIN states s ON s.code = p.state_code
    JOIN variants v ON v.id = p.variant_id AND v.is_active
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE p.valid_during @> $1::date AND p.withdrawn_at IS NULL
     AND ($2::text IS NULL OR p.state_code = $2) AND ($3::text IS NULL OR v.id = $3)
   ORDER BY s.code, v.id`;

const SQL_LIVE_RULES = `${SELECT_TAX_RULE}
    FROM tax_rules
   WHERE valid_during @> $1::date AND withdrawn_at IS NULL`;

type CarRow = Variant & { amount_paise: number; state_code: string; state_name: string };
export type RuleGap = {
  variantId: string;
  name: string;
  stateCode: string;
  asOf: IsoDate;
  problem: string;
};
type Queryable = Pick<PoolClient, "query">;

/** Buyers we'd have no price for on `asOf`. An RTO with rules of its own is checked as well. */
export async function findRuleGaps(
  client: Queryable,
  findProblems: RuleProblemFinder,
  asOf: IsoDate,
  only: { stateCode?: string; variantId?: string } = {},
): Promise<RuleGap[]> {
  const cars = await client.query<CarRow>(SQL_PRICED_CARS, [
    asOf,
    only.stateCode ?? null,
    only.variantId ?? null,
  ]);
  if (cars.rows.length === 0) return [];
  const rules = (await client.query<TaxRuleRow>(SQL_LIVE_RULES, [asOf])).rows.map(toTaxRule);
  const rtosWithRules = rules.flatMap(({ jurisdiction }) =>
    jurisdiction.level === "rto" ? [jurisdiction.code] : [],
  );
  return cars.rows.flatMap(({ amount_paise, state_code, state_name, ...variant }) => {
    const rtos = rtosWithRules.filter((code) => code.startsWith(`${state_code}-`));
    const problems = ["", ...rtos].flatMap((rtoCode) => {
      const location = { stateCode: state_code, stateName: state_name, rtoCode };
      const input: RuleCheckInput = { variant, amount: paise(amount_paise), location, rules, asOf };
      return findProblems(input);
    });
    const name = [variant.brand, variant.model, variant.name].join(" ");
    return [...new Set(problems)].map((problem) => ({
      variantId: variant.id,
      name,
      stateCode: state_code,
      asOf,
      problem,
    }));
  });
}

/** For a price being saved: refuses it unless every buyer of the car could be priced with it. */
export async function assertRulesCover(
  client: Queryable,
  findProblems: RuleProblemFinder,
  { asOf, ...only }: { variantId: string; stateCode: string; asOf: IsoDate },
): Promise<void> {
  await client.query(SQL_SHARE_RULES);
  const [gap] = await findRuleGaps(client, findProblems, asOf, only);
  if (gap) {
    throw new RulesIncompleteError(
      `${gap.problem} Add the tax rule first, then publish the price.`,
    );
  }
}
