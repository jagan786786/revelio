/**
 * npm run db:coverage: what we can price, and on what evidence. Prices every offered car in every
 * RTO we cover, for every kind of buyer and payment, today and on each day of the next months on
 * which a price, a rule or an insurance range begins or ends. The price is worked out by the same
 * code as for buyers. Only reads.
 */
import type { Pool, PoolClient } from "pg";
import { FairPriceService, PostgresFairPriceRepository } from "../features/fair-price/index.js";
import { FairPriceError } from "../shared/domain/pricing.errors.js";
import { OWNER_TYPES, PAYMENT_MODES } from "../shared/domain/purchase.js";
import type { IsoDate } from "../shared/utils/types.js";

/** The last of them included. */
export const AHEAD_DAYS = 90;

export type CoverageReport = {
  asOf: IsoDate;
  /** Every day that was tried: `asOf`, and those on which something changes. */
  days: IsoDate[];
  combinations: number;
  priced: number;
  /** A combination without a price, and why. The same reason for several buyers is one line. */
  gaps: { variantId: string; rtoCode: string; day: IsoDate; reason: string; buyers: number }[];
  /** Rules that nobody compared with the authority's text, in force now or within the next months. */
  uncheckedRules: { id: number; rule: string; source: string; from: IsoDate }[];
  /** What ends within the next months: somebody has to look whether it goes on. */
  ending: { what: string; lastDay: IsoDate }[];
  /** Quotes that buyers can't see: not reviewed, or without evidence. */
  quotes: { approved: number; toReview: number };
};

const SQL_CARS = "SELECT id FROM variants WHERE is_active ORDER BY id";
const SQL_PLACES = `
  SELECT DISTINCT ON (p.state_code, p.rto_code) coalesce(p.rto_code, p.state_code) AS "rtoCode", p.pincode
    FROM pincodes p
   WHERE EXISTS (SELECT 1 FROM ex_showroom_prices x
                  WHERE x.state_code = p.state_code AND x.withdrawn_at IS NULL)
   ORDER BY p.state_code, p.rto_code, p.pincode`;
const IN_FORCE =
  "withdrawn_at IS NULL AND valid_during && daterange($1::date, $1::date + $2::int, '[]')";
const SQL_CHANGES = `
  SELECT DISTINCT day::text AS day FROM (
    SELECT lower(valid_during) AS day FROM ex_showroom_prices WHERE ${IN_FORCE}
    UNION SELECT upper(valid_during) FROM ex_showroom_prices WHERE ${IN_FORCE}
    UNION SELECT lower(valid_during) FROM tax_rules WHERE ${IN_FORCE}
    UNION SELECT upper(valid_during) FROM tax_rules WHERE ${IN_FORCE}
    UNION SELECT lower(valid_during) FROM insurance_bands WHERE ${IN_FORCE}
    UNION SELECT upper(valid_during) FROM insurance_bands WHERE ${IN_FORCE}) AS changes
   WHERE day > $1::date AND day <= $1::date + $2::int ORDER BY day`;
const RULE = `concat_ws(' ', jurisdiction_code, component, owner_type, payment_mode,
                        array_to_string(fuels, '/'))`;
const SQL_UNCHECKED = `
  SELECT id::int AS id, ${RULE} AS rule, source_reference AS source,
         lower(valid_during)::text AS "from" FROM tax_rules
   WHERE ${IN_FORCE} AND reviewed_at IS NULL ORDER BY id`;
const SQL_ENDING = `
  SELECT what, (ends - 1)::text AS "lastDay" FROM (
    SELECT 'rule ' || id || ': ' || ${RULE} AS what, upper(valid_during) AS ends FROM tax_rules
     WHERE ${IN_FORCE}
    UNION ALL
    SELECT 'price of ' || variant_id || ' in ' || state_code, upper(valid_during)
      FROM ex_showroom_prices WHERE ${IN_FORCE}
    UNION ALL
    SELECT 'insurance range of ' || state_code, upper(valid_during) FROM insurance_bands
     WHERE ${IN_FORCE}) AS all_of_them
   WHERE ends - 1 <= $1::date + $2::int ORDER BY ends, what`;
const SQL_QUOTES = `
  SELECT count(*) FILTER (WHERE review = 'approved')::int AS approved,
         count(*) FILTER (WHERE review IS NULL)::int AS "toReview"
    FROM showroom_offers WHERE withdrawn_at IS NULL AND valid_during @> $1::date`;

type Db = Pick<Pool | PoolClient, "query">;
const rowsOf = async <T extends object>(db: Db, sql: string, values: unknown[]): Promise<T[]> =>
  (await db.query<T>(sql, values)).rows;

export async function coverage(pool: Pool, asOf: IsoDate): Promise<CoverageReport> {
  const period = [asOf, AHEAD_DAYS];
  const cars = await rowsOf<{ id: string }>(pool, SQL_CARS, []);
  const places = await rowsOf<{ rtoCode: string; pincode: string }>(pool, SQL_PLACES, []);
  const changes = await rowsOf<{ day: IsoDate }>(pool, SQL_CHANGES, period);
  const days = [asOf, ...changes.map((change) => change.day)];

  const prices = new FairPriceService(new PostgresFairPriceRepository(pool));
  const gaps = new Map<string, CoverageReport["gaps"][number]>();
  let combinations = 0;
  for (const day of days) {
    for (const { id: variantId } of cars) {
      for (const { rtoCode, pincode } of places) {
        for (const ownerType of OWNER_TYPES) {
          for (const paymentMode of PAYMENT_MODES) {
            combinations += 1;
            const purchase = { variantId, pincode, ownerType, paymentMode, asOf: day };
            const reason = await problemWith(prices.calculate(purchase));
            if (reason === null) continue;
            const name = [variantId, rtoCode, day, reason].join("|");
            const known = gaps.get(name) ?? { variantId, rtoCode, day, reason, buyers: 0 };
            gaps.set(name, { ...known, buyers: known.buyers + 1 });
          }
        }
      }
    }
  }
  const [quotes = { approved: 0, toReview: 0 }] = await rowsOf<CoverageReport["quotes"]>(
    pool,
    SQL_QUOTES,
    [asOf],
  );
  const missing = [...gaps.values()].reduce((sum, gap) => sum + gap.buyers, 0);
  return {
    ...{ asOf, days, combinations, priced: combinations - missing, gaps: [...gaps.values()] },
    uncheckedRules: await rowsOf(pool, SQL_UNCHECKED, period),
    ending: await rowsOf(pool, SQL_ENDING, period),
    quotes,
  };
}

async function problemWith(price: Promise<unknown>): Promise<string | null> {
  try {
    await price;
    return null;
  } catch (error) {
    if (error instanceof FairPriceError) return error.message;
    throw error;
  }
}

/** For people. The last line says whether it is good enough to open. */
export function inWords(report: CoverageReport): string {
  const { asOf, days, combinations, priced, gaps, uncheckedRules, ending, quotes } = report;
  const list = (title: string, lines: string[]) =>
    lines.length > 0
      ? [`${title} (${String(lines.length)}):`, ...lines.map((l) => `  - ${l}`)]
      : [];
  return [
    `Prices on ${asOf} and on ${String(days.length - 1)} later days on which something changes:`,
    `${String(priced)} of ${String(combinations)} combinations of car, RTO, buyer and payment have one.`,
    ...list(
      "No price",
      gaps.map(
        (gap) =>
          `${gap.variantId}, ${gap.rtoCode}, ${gap.day}: ${gap.reason} (${String(gap.buyers)} kinds of buyer)`,
      ),
    ),
    ...list(
      "Rules nobody compared with the official text",
      uncheckedRules.map(
        (rule) =>
          `${String(rule.id)} ${rule.rule}${rule.from > asOf ? ` (from ${rule.from})` : ""}: ${rule.source}`,
      ),
    ),
    ...list(
      `Ends within ${String(AHEAD_DAYS)} days`,
      ending.map((one) => `${one.lastDay}: ${one.what}`),
    ),
    `Quotes in force: ${String(quotes.approved)} approved, ${String(quotes.toReview)} waiting for a review.`,
    isReady(report)
      ? "Everything we offer has a price and checked rules."
      : "NOT READY: see above.",
  ].join("\n");
}

export const isReady = ({ combinations, gaps, uncheckedRules }: CoverageReport): boolean =>
  combinations > 0 && gaps.length === 0 && uncheckedRules.length === 0;
