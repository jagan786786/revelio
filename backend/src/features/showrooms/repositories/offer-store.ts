/**
 * Writing and reading quotes, line by line: shared by publishing (showroom.pg-repository) and
 * the admin's corrections and imports (offer-record.repository). Functions take the caller's
 * connection, so several steps can share one transaction.
 */
import type { Pool, PoolClient } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import type { InsuranceDetails } from "../../../shared/domain/insurance-package.js";
import type { OwnerType } from "../../../shared/domain/purchase.js";
import type { BenefitKind } from "../../../shared/domain/benefits.js";
import { paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import {
  OfferVersionConflictError,
  ShowroomNotFoundError,
  VariantNotSoldHereError,
} from "../errors/showroom.errors.js";
import {
  OFFER_PUBLISHED,
  type NewShowroomOffer,
  type OfferBenefit,
  type OfferCharge,
  type OfferPublished,
  type OfferSource,
  type PublishedOffer,
  type ShowroomOffer,
} from "../models/showroom.model.js";

export type OfferRow = {
  offer_id: number;
  showroom_id: string;
  variant_id: string;
  owner_type: OwnerType;
  valid_from: IsoDate;
  valid_until: IsoDate | null;
  waiting_days: number | null;
  source: OfferSource;
  collected_on: IsoDate;
  insurance_details: InsuranceDetails | null;
};

export const OFFER_COLUMNS = `
  o.id AS offer_id, o.showroom_id, o.variant_id, o.owner_type,
  lower(o.valid_during) AS valid_from, upper(o.valid_during) AS valid_until,
  o.waiting_days, o.source, o.collected_on, o.insurance_details`;

const SQL_CHARGES = `
  SELECT offer_id, code, amount_paise FROM showroom_offer_charges
   WHERE offer_id = ANY($1::bigint[]) ORDER BY offer_id, code`;

const SQL_BENEFITS = `
  SELECT offer_id, kind, description, value_paise, conditions FROM showroom_offer_benefits
   WHERE offer_id = ANY($1::bigint[]) ORDER BY offer_id, id`;

/**
 * Close the showroom's open offer for this car and kind of buyer the day before the new one starts, then
 * insert the new one with its charges and benefits, all in one transaction. Buyers see it once
 * it is approved (offer-review).
 */
export async function publishOffer(
  client: PoolClient,
  offer: NewShowroomOffer,
): Promise<PublishedOffer> {
  // Serialise publishers for this showroom across processes (same reasoning as
  // ex-showroom prices): lock the showroom row first, then read the open offer.
  const showroom = await client.query<{ brand_id: number }>(
    "SELECT brand_id FROM showrooms WHERE id = $1 AND is_active FOR NO KEY UPDATE",
    [offer.showroomId],
  );
  const brandId = showroom.rows[0]?.brand_id;
  if (brandId === undefined) throw new ShowroomNotFoundError(offer.showroomId);

  const variant = await client.query<{ brand_id: number }>(
    "SELECT m.brand_id FROM variants v JOIN models m ON m.id = v.model_id WHERE v.id = $1 AND v.is_active",
    [offer.variantId],
  );
  if (variant.rows[0]?.brand_id !== brandId) {
    throw new VariantNotSoldHereError(offer.showroomId, offer.variantId);
  }

  const open = await client.query<{ id: number; valid_from: IsoDate }>(
    `SELECT id, lower(valid_during) AS valid_from FROM showroom_offers
        WHERE showroom_id = $1 AND variant_id = $2 AND owner_type = $3
          AND upper_inf(valid_during) AND withdrawn_at IS NULL
          FOR UPDATE`,
    [offer.showroomId, offer.variantId, offer.ownerType],
  );
  const current = open.rows[0];
  if (current && current.valid_from >= offer.effectiveFrom) {
    throw new OfferVersionConflictError(
      `The current offer starts on ${current.valid_from}. A new offer must start after it.`,
    );
  }
  if (current) {
    await client.query(
      "UPDATE showroom_offers SET valid_during = daterange(lower(valid_during), $2::date) WHERE id = $1",
      [current.id, offer.effectiveFrom],
    );
  }

  const inserted = await client.query<{ id: number }>(
    `INSERT INTO showroom_offers
         (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, notes, created_by,
          owner_type, insurance_details)
       VALUES ($1, $2, daterange($3::date, NULL), $4, $5, $6, $7, $8, $9, $10)
       RETURNING id`,
    [
      offer.showroomId,
      offer.variantId,
      offer.effectiveFrom,
      offer.waitingDays,
      offer.source,
      offer.collectedOn,
      offer.notes,
      offer.createdBy,
      offer.ownerType,
      offer.insurance,
    ],
  );
  const id = inserted.rows[0]?.id;
  if (id === undefined) throw new Error("INSERT … RETURNING returned no row");

  await insertLines(client, id, offer);
  await recordActivity(client, {
    by: offer.createdBy,
    action: "quote.published",
    entity: "quote",
    entityId: id,
    details: {
      showroomId: offer.showroomId,
      variantId: offer.variantId,
      ownerType: offer.ownerType,
      validFrom: offer.effectiveFrom,
      totalPaise: totalOf(offer),
    },
  });
  return { id, supersededId: current?.id ?? null };
}

/** Locks the showroom of quote $1: the first step of every change to a quote. */
export const SQL_LOCK_SHOWROOM = `
  SELECT 1 FROM showrooms
   WHERE id = (SELECT showroom_id FROM showroom_offers WHERE id = $1)
     FOR NO KEY UPDATE`;

/** Buyers are told on the day the quote starts: before that, the page the alert opens hasn't got it. */
export function announceOffer(
  client: PoolClient,
  payload: OfferPublished,
  startsOn: IsoDate,
): Promise<void> {
  return addToOutbox(client, { kind: OFFER_PUBLISHED, payload }, { notBefore: startsOn });
}

/** One statement per table, whatever the number of lines (arrays, not string building). */
export async function insertLines(
  client: PoolClient,
  id: number,
  offer: Pick<NewShowroomOffer, "charges" | "benefits">,
): Promise<void> {
  await client.query(
    `INSERT INTO showroom_offer_charges (offer_id, code, amount_paise)
       SELECT $1, code, amount FROM unnest($2::text[], $3::bigint[]) AS c (code, amount)`,
    [id, offer.charges.map((c) => c.code), offer.charges.map((c) => c.amount)],
  );
  if (offer.benefits.length > 0) {
    await client.query(
      `INSERT INTO showroom_offer_benefits (offer_id, kind, description, value_paise, conditions)
         SELECT $1, kind::benefit_kind, description, value, conditions
           FROM unnest($2::text[], $3::text[], $4::bigint[], $5::text[])
                AS b (kind, description, value, conditions)`,
      [
        id,
        offer.benefits.map((b) => b.kind),
        offer.benefits.map((b) => b.description),
        offer.benefits.map((b) => b.value),
        offer.benefits.map((b) => b.conditions),
      ],
    );
  }
}

export const totalOf = (offer: Pick<NewShowroomOffer, "charges">): number =>
  offer.charges.reduce((sum, charge) => sum + charge.amount, 0);

/** Attaches charges and benefits to offer rows: two queries for any number of offers. */
export async function withLines(pool: Pool, rows: OfferRow[]): Promise<ShowroomOffer[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.offer_id);
  const [charges, benefits] = await Promise.all([
    pool.query<{ offer_id: number; code: string; amount_paise: number }>(SQL_CHARGES, [ids]),
    pool.query<{
      offer_id: number;
      kind: BenefitKind;
      description: string;
      value_paise: number;
      conditions: string | null;
    }>(SQL_BENEFITS, [ids]),
  ]);
  const chargesBy = groupBy(charges.rows, (row): OfferCharge => ({
    code: row.code,
    amount: paise(row.amount_paise),
  }));
  const benefitsBy = groupBy(benefits.rows, (row): OfferBenefit => ({
    kind: row.kind,
    description: row.description,
    value: paise(row.value_paise),
    conditions: row.conditions,
  }));
  return rows.map((row) => ({
    id: row.offer_id,
    showroomId: row.showroom_id,
    variantId: row.variant_id,
    ownerType: row.owner_type,
    validFrom: row.valid_from,
    validUntil: row.valid_until,
    waitingDays: row.waiting_days,
    source: row.source,
    collectedOn: row.collected_on,
    charges: chargesBy.get(row.offer_id) ?? [],
    benefits: benefitsBy.get(row.offer_id) ?? [],
    insurance: row.insurance_details,
  }));
}

function groupBy<Row extends { offer_id: number }, Item>(
  rows: Row[],
  map: (row: Row) => Item,
): Map<number, Item[]> {
  const groups = new Map<number, Item[]>();
  for (const row of rows) {
    const items = groups.get(row.offer_id) ?? [];
    items.push(map(row));
    groups.set(row.offer_id, items);
  }
  return groups;
}
