/**
 * REPOSITORY (Postgres): the only showrooms file with SQL. Every query is parameterised.
 * A comparison is three queries whatever the number of showrooms (no N+1): the offers in
 * range, then all their charges and benefits, then their history.
 */
import type { Pool } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";
import { paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import { OfferVersionConflictError, VariantNotSoldHereError } from "../errors/showroom.errors.js";
import {
  MONEY_OFF_KINDS,
  type GeoPoint,
  type NearbyOffer,
  type NewShowroomOffer,
  type OfferHistoryPoint,
  type PublishedOffer,
  type Showroom,
  type ShowroomContact,
  type Ranking,
  type ShowroomOffer,
} from "../models/showroom.model.js";
import { OFFER_COLUMNS, publishOffer, withLines, type OfferRow } from "./offer-store.js";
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

const SHOWROOM_COLUMNS = `
  s.id, s.name, b.name AS brand, s.address, s.area, s.pincode, s.latitude, s.longitude,
  s.phone, s.whatsapp, s.email, s.website, s.opening_hours`;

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

// Has every charge a buyer will pay ($10), as the evaluator judges it.
const COMPLETE = `
  (SELECT count(DISTINCT c.code) FROM showroom_offer_charges c
    WHERE c.offer_id = o.id AND c.code = ANY($10::text[])) = cardinality($10::text[])`;

// A latitude band first (cheap), then the exact distance.
const SQL_CANDIDATES = `
  SELECT ${SHOWROOM_COLUMNS}, ${OFFER_COLUMNS}, d.km,
         ${payableSql("$7")} AS payable, ${INCLUDED} AS included, count(*) OVER () AS total,
         round(d.km::numeric, 1) AS shown_km, ${COMPLETE} AS complete
    FROM showroom_offers o
    JOIN showrooms s ON s.id = o.showroom_id AND s.is_active
    JOIN brands b ON b.id = s.brand_id
    CROSS JOIN LATERAL (SELECT ${DISTANCE_KM} AS km) d
   WHERE o.variant_id = $1
     AND o.valid_during @> $5::date AND o.withdrawn_at IS NULL
     AND $5::date - o.collected_on <= $9::int
     AND s.latitude BETWEEN $2 - $6::numeric AND $2 + $6::numeric
     AND d.km <= $4`;

// One fixed query per ranking (chosen by the validated enum, never built from input).
// Complete quotes first, then the ranking and its ties, exactly as rankOffers() orders them:
// otherwise the limit could cut the very quotes that belong at the top.
const offersNear = (by: string) =>
  `SELECT * FROM (${SQL_CANDIDATES}) c ORDER BY complete DESC, ${by} shown_km, id COLLATE "C" LIMIT $8`;
const SQL_OFFERS_NEAR: Record<Ranking, string> = {
  value: offersNear("payable - included,"),
  price: offersNear("payable,"),
  distance: offersNear(""),
  delivery: offersNear("waiting_days NULLS LAST,"),
};

const SQL_SHOWROOM = `
  SELECT ${SHOWROOM_COLUMNS}
    FROM showrooms s JOIN brands b ON b.id = s.brand_id
   WHERE s.id = $1 AND s.is_active`;

const SQL_CURRENT_OFFERS = `
  SELECT ${OFFER_COLUMNS}
    FROM showroom_offers o
   WHERE o.showroom_id = $1 AND o.valid_during @> $2::date AND o.withdrawn_at IS NULL
     AND $2::date - o.collected_on <= $3::int
   ORDER BY o.variant_id`;

// The latest few quotes per showroom up to asOf: what you'd have paid each time.
const SQL_HISTORY = `
  SELECT showroom_id, valid_from, payable FROM (
    SELECT o.showroom_id, lower(o.valid_during) AS valid_from,
           ${payableSql("$4")} AS payable,
           row_number() OVER (PARTITION BY o.showroom_id ORDER BY lower(o.valid_during) DESC) AS n
      FROM showroom_offers o
     WHERE o.showroom_id = ANY($1::text[]) AND o.variant_id = $2 AND lower(o.valid_during) <= $3::date
       AND o.withdrawn_at IS NULL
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
  constructor(
    private readonly pool: Pool,
    /** Buyers don't see a quote collected longer ago than this: prices move on. */
    private readonly hideQuotesAfterDays: number,
  ) {}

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
    required: string[];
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
        this.hideQuotesAfterDays,
        query.required,
      ],
    );
    if (rows.length === 0) return { offers: [], total: 0 };

    const offers = await withLines(this.pool, rows);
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
    const { rows } = await this.pool.query<OfferRow>(SQL_CURRENT_OFFERS, [
      showroomId,
      asOf,
      this.hideQuotesAfterDays,
    ]);
    return withLines(this.pool, rows);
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
      return await withTransaction(this.pool, (client) => publishOffer(client, offer));
    } catch (error) {
      if ((error as { code?: unknown } | null)?.code === PG_EXCLUSION_VIOLATION) {
        throw new OfferVersionConflictError("Another offer was published at the same time. Retry.");
      }
      throw error;
    }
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
