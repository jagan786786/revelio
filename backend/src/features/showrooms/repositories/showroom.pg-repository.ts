/**
 * REPOSITORY (Postgres): the only showrooms file with SQL. Every query is parameterised.
 * A comparison is three queries whatever the number of showrooms (no N+1): the offers in
 * range, then all their charges and benefits, then their history.
 */
import type { Pool, PoolClient } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";
import { addToOutbox } from "../../../shared/outbox/outbox.js";
import { paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import {
  OfferVersionConflictError,
  ShowroomNotFoundError,
  VariantNotSoldHereError,
} from "../errors/showroom.errors.js";
import {
  MONEY_OFF_KINDS,
  OFFER_PUBLISHED,
  type BenefitKind,
  type GeoPoint,
  type NearbyOffer,
  type NewShowroomOffer,
  type OfferBenefit,
  type OfferCharge,
  type OfferHistoryPoint,
  type OfferPublished,
  type OfferSource,
  type PublishedOffer,
  type Showroom,
  type ShowroomContact,
  type Ranking,
  type ShowroomOffer,
} from "../models/showroom.model.js";
import type { ShowroomRepository } from "./showroom.repository.js";

const PG_EXCLUSION_VIOLATION = "23P01";
const KM_PER_DEGREE_LATITUDE = 111.32;
const HISTORY_POINTS = 3;

type ShowroomRow = {
  id: string;
  name: string;
  brand: string;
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
};

type OfferRow = {
  offer_id: number;
  showroom_id: string;
  variant_id: string;
  valid_from: IsoDate;
  valid_until: IsoDate | null;
  waiting_days: number | null;
  source: OfferSource;
  collected_on: IsoDate;
};

const SHOWROOM_COLUMNS = `
  s.id, s.name, b.name AS brand, s.address, s.area, s.pincode, s.latitude, s.longitude,
  s.phone, s.whatsapp, s.email, s.website, s.opening_hours`;

const OFFER_COLUMNS = `
  o.id AS offer_id, o.showroom_id, o.variant_id,
  lower(o.valid_during) AS valid_from, upper(o.valid_during) AS valid_until,
  o.waiting_days, o.source, o.collected_on`;

// Great-circle distance in km between the showroom and ($2, $3), by the haversine formula.
const DISTANCE_KM = `
  2 * 6371 * asin(sqrt(
    power(sin(radians(s.latitude - $2) / 2), 2)
    + cos(radians($2)) * cos(radians(s.latitude)) * power(sin(radians(s.longitude - $3) / 2), 2)
  ))`;

// What everyone pays (charges − unconditional money-off) and what included extras are worth,
// in SQL, so the candidates can be ordered by the buyer's ranking BEFORE the limit. $7 is the
// list of money-off benefit kinds (MONEY_OFF_KINDS), the same list the evaluator uses.
// `kinds` is the placeholder that carries that list in each query ("$7", "$4"): fixed text.
const payableSql = (kinds: string) => `
  (SELECT coalesce(sum(c.amount_paise), 0) FROM showroom_offer_charges c WHERE c.offer_id = o.id)
  - (SELECT coalesce(sum(x.value_paise), 0) FROM showroom_offer_benefits x
      WHERE x.offer_id = o.id AND x.conditions IS NULL AND x.kind::text = ANY(${kinds}::text[]))`;
const INCLUDED = `
  (SELECT coalesce(sum(x.value_paise), 0) FROM showroom_offer_benefits x
    WHERE x.offer_id = o.id AND x.conditions IS NULL AND NOT (x.kind::text = ANY($7::text[])))`;

// A latitude band first (cheap), then the exact distance.
const SQL_CANDIDATES = `
  SELECT ${SHOWROOM_COLUMNS}, ${OFFER_COLUMNS}, d.km,
         ${payableSql("$7")} AS payable, ${INCLUDED} AS included, count(*) OVER () AS total
    FROM showroom_offers o
    JOIN showrooms s ON s.id = o.showroom_id AND s.is_active
    JOIN brands b ON b.id = s.brand_id
    CROSS JOIN LATERAL (SELECT ${DISTANCE_KM} AS km) d
   WHERE o.variant_id = $1
     AND o.valid_during @> $5::date
     AND s.latitude BETWEEN $2 - $6::numeric AND $2 + $6::numeric
     AND d.km <= $4`;

// One fixed query per ranking (chosen by the validated enum, never built from input).
const SQL_OFFERS_NEAR: Record<Ranking, string> = {
  value: `SELECT * FROM (${SQL_CANDIDATES}) c ORDER BY payable - included, km, id LIMIT $8`,
  price: `SELECT * FROM (${SQL_CANDIDATES}) c ORDER BY payable, km, id LIMIT $8`,
  distance: `SELECT * FROM (${SQL_CANDIDATES}) c ORDER BY km, id LIMIT $8`,
  delivery: `SELECT * FROM (${SQL_CANDIDATES}) c ORDER BY waiting_days NULLS LAST, km, id LIMIT $8`,
};

const SQL_SHOWROOM = `
  SELECT ${SHOWROOM_COLUMNS}
    FROM showrooms s JOIN brands b ON b.id = s.brand_id
   WHERE s.id = $1 AND s.is_active`;

const SQL_CURRENT_OFFERS = `
  SELECT ${OFFER_COLUMNS}
    FROM showroom_offers o
   WHERE o.showroom_id = $1 AND o.valid_during @> $2::date
   ORDER BY o.variant_id`;

const SQL_CHARGES = `
  SELECT offer_id, code, amount_paise FROM showroom_offer_charges
   WHERE offer_id = ANY($1::bigint[]) ORDER BY offer_id, code`;

const SQL_BENEFITS = `
  SELECT offer_id, kind, description, value_paise, conditions FROM showroom_offer_benefits
   WHERE offer_id = ANY($1::bigint[]) ORDER BY offer_id, id`;

// The latest few quotes per showroom up to asOf: what you'd have paid each time.
const SQL_HISTORY = `
  SELECT showroom_id, valid_from, payable FROM (
    SELECT o.showroom_id, lower(o.valid_during) AS valid_from,
           ${payableSql("$4")} AS payable,
           row_number() OVER (PARTITION BY o.showroom_id ORDER BY lower(o.valid_during) DESC) AS n
      FROM showroom_offers o
     WHERE o.showroom_id = ANY($1::text[]) AND o.variant_id = $2 AND lower(o.valid_during) <= $3::date
  ) h
  WHERE n <= ${String(HISTORY_POINTS)}
  ORDER BY showroom_id, valid_from`;

const SQL_PINCODE_LOCATION = `SELECT latitude, longitude FROM pincodes WHERE pincode = $1`;

const SQL_CONTACT = `
  SELECT s.id, s.name, s.phone, s.whatsapp, s.email,
         s.brand_id = m.brand_id AS sells_variant,
         concat_ws(' ', vb.name, m.name, v.name) AS variant_name
    FROM showrooms s
    JOIN variants v ON v.id = $2
    JOIN models m ON m.id = v.model_id
    JOIN brands vb ON vb.id = m.brand_id
   WHERE s.id = $1 AND s.is_active`;

export class PostgresShowroomRepository implements ShowroomRepository {
  constructor(private readonly pool: Pool) {}

  async findPincodeLocation(pincode: string): Promise<GeoPoint | null> {
    const { rows } = await this.pool.query<{ latitude: string | null; longitude: string | null }>(
      SQL_PINCODE_LOCATION,
      [pincode],
    );
    const row = rows[0];
    if (!row || row.latitude === null || row.longitude === null) return null;
    return { latitude: Number(row.latitude), longitude: Number(row.longitude) };
  }

  async findOffersNear(query: {
    variantId: string;
    origin: GeoPoint;
    radiusKm: number;
    asOf: IsoDate;
    ranking: Ranking;
    limit: number;
  }): Promise<{ offers: NearbyOffer[]; total: number }> {
    const { rows } = await this.pool.query<ShowroomRow & OfferRow & { km: number; total: number }>(
      SQL_OFFERS_NEAR[query.ranking],
      [
        query.variantId,
        query.origin.latitude,
        query.origin.longitude,
        query.radiusKm,
        query.asOf,
        query.radiusKm / KM_PER_DEGREE_LATITUDE,
        MONEY_OFF_KINDS,
        query.limit,
      ],
    );
    if (rows.length === 0) return { offers: [], total: 0 };

    const offers = await this.withLines(rows);
    const history = await this.history(
      rows.map((row) => row.id),
      query.variantId,
      query.asOf,
    );
    return {
      total: rows[0]?.total ?? rows.length,
      offers: rows.map((row, index) => ({
        showroom: toShowroom(row),
        distanceKm: Math.round(row.km * 10) / 10,
        offer: offers[index] as ShowroomOffer,
        history: history.get(row.id) ?? [],
      })),
    };
  }

  async findShowroom(showroomId: string): Promise<Showroom | null> {
    const { rows } = await this.pool.query<ShowroomRow>(SQL_SHOWROOM, [showroomId]);
    return rows[0] ? toShowroom(rows[0]) : null;
  }

  async findCurrentOffers(showroomId: string, asOf: IsoDate): Promise<ShowroomOffer[]> {
    const { rows } = await this.pool.query<OfferRow>(SQL_CURRENT_OFFERS, [showroomId, asOf]);
    return this.withLines(rows);
  }

  async findContact(showroomId: string, variantId: string): Promise<ShowroomContact | null> {
    const { rows } = await this.pool.query<{
      id: string;
      name: string;
      phone: string;
      whatsapp: string | null;
      email: string | null;
      sells_variant: boolean;
      variant_name: string;
    }>(SQL_CONTACT, [showroomId, variantId]);
    const row = rows[0];
    if (!row) return null;
    if (!row.sells_variant) throw new VariantNotSoldHereError(showroomId, variantId);
    return {
      showroomId: row.id,
      showroomName: row.name,
      variantName: row.variant_name,
      phone: row.phone,
      whatsapp: row.whatsapp,
      email: row.email,
    };
  }

  async publishOffer(offer: NewShowroomOffer): Promise<PublishedOffer> {
    try {
      return await withTransaction(this.pool, (client) => this.replaceOpenOffer(client, offer));
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === PG_EXCLUSION_VIOLATION) {
        throw new OfferVersionConflictError("Another offer was published at the same time. Retry.");
      }
      throw error;
    }
  }

  /**
   * Close the showroom's open offer for this car the day before the new one starts, then
   * insert the new one with its charges and benefits, and the event that announces it, all in
   * one transaction.
   */
  private async replaceOpenOffer(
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
        WHERE showroom_id = $1 AND variant_id = $2 AND upper_inf(valid_during)
          FOR UPDATE`,
      [offer.showroomId, offer.variantId],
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
         (showroom_id, variant_id, valid_during, waiting_days, source, collected_on, notes, created_by)
       VALUES ($1, $2, daterange($3::date, NULL), $4, $5, $6, $7, $8)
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
      ],
    );
    const id = inserted.rows[0]?.id;
    if (id === undefined) throw new Error("INSERT … RETURNING returned no row");

    // One statement per table, whatever the number of lines (arrays, not string building).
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
    const { showroomId, variantId } = offer;
    const payload: OfferPublished = { offerId: id, showroomId, variantId };
    await addToOutbox(client, { kind: OFFER_PUBLISHED, payload });
    return { id, supersededId: current?.id ?? null };
  }

  /** Attaches charges and benefits to offer rows: two queries for any number of offers. */
  private async withLines(rows: OfferRow[]): Promise<ShowroomOffer[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.offer_id);
    const [charges, benefits] = await Promise.all([
      this.pool.query<{ offer_id: number; code: string; amount_paise: number }>(SQL_CHARGES, [ids]),
      this.pool.query<{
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
      validFrom: row.valid_from,
      validUntil: row.valid_until,
      waitingDays: row.waiting_days,
      source: row.source,
      collectedOn: row.collected_on,
      charges: chargesBy.get(row.offer_id) ?? [],
      benefits: benefitsBy.get(row.offer_id) ?? [],
    }));
  }

  private async history(
    showroomIds: string[],
    variantId: string,
    asOf: IsoDate,
  ): Promise<Map<string, OfferHistoryPoint[]>> {
    const { rows } = await this.pool.query<{
      showroom_id: string;
      valid_from: IsoDate;
      /** sum() of bigint is numeric, which pg returns as a string. */
      payable: string;
    }>(SQL_HISTORY, [showroomIds, variantId, asOf, MONEY_OFF_KINDS]);
    const byShowroom = new Map<string, OfferHistoryPoint[]>();
    for (const row of rows) {
      const points = byShowroom.get(row.showroom_id) ?? [];
      points.push({ validFrom: row.valid_from, payable: paise(Number(row.payable)) });
      byShowroom.set(row.showroom_id, points);
    }
    return byShowroom;
  }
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

function toShowroom(row: ShowroomRow): Showroom {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    address: row.address,
    area: row.area,
    pincode: row.pincode,
    location: { latitude: Number(row.latitude), longitude: Number(row.longitude) },
    contact: { phone: row.phone, whatsapp: row.whatsapp, email: row.email, website: row.website },
    openingHours: row.opening_hours,
  };
}
