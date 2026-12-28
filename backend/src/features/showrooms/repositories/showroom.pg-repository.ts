/**
 * REPOSITORY (Postgres): the only showrooms file with SQL. Every query is parameterised.
 * A comparison is three queries whatever the number of showrooms (no N+1): the offers in
 * range, then all their charges and benefits, then their history.
 */
import type { Pool } from "pg";
import { withTransaction } from "../../../shared/database/transaction.js";
import { quoteForBuyer } from "../../../shared/database/quote-for-buyer.js";
import type { OwnerType } from "../../../shared/domain/purchase.js";
import { visibleOffer } from "../../../shared/database/visible-offer.js";
import { NO_EXTREMES } from "../engine/ranking.js";
import { paise } from "../../../shared/utils/money.js";
import type { IsoDate } from "../../../shared/utils/types.js";
import { OfferVersionConflictError, VariantNotSoldHereError } from "../errors/showroom.errors.js";
import {
  MONEY_OFF_KINDS,
  type ChargeDifference,
  type Extremes,
  type Origin,
  type NearbyOffer,
  type NewShowroomOffer,
  type OfferHistoryPoint,
  type OfferStatus,
  type PublishedOffer,
  type Showroom,
  type ShowroomContact,
  type ShowroomNearby,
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

type ExtremesRow = {
  complete_offers: number;
  lowest_payable: string | null;
  highest_payable: string | null;
  lowest_value: string | null;
  nearest_km: string | null;
  fewest_days: number | null;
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

/** Placeholders of the four lists in one query. */
type AdjustmentLists = [string, string, string, string];
const CANDIDATE_LISTS: AdjustmentLists = ["$12", "$13", "$14", "$15"];

// What everyone pays (charges − unconditional money-off) and what included extras are worth,
// in SQL, so the candidates can be ordered by the buyer's ranking BEFORE the limit. $7 is the
// list of money-off benefit kinds (MONEY_OFF_KINDS), the same list the evaluator uses.
// `kinds` is the placeholder that carries that list in each query ("$7", "$4"): fixed text. So is
// `differences`: four lists of one length, what this buyer pays differently on a quote made for
// another kind of buyer, as adjustFor() does it (engine/buyer-adjustment.ts).
const adjustmentsSql = ([quotedFor, code, difference, onlyThisBuyer]: AdjustmentLists) => `
  unnest(${quotedFor}::text[], ${code}::text[], ${difference}::bigint[], ${onlyThisBuyer}::boolean[])
    AS adj (quoted_for, code, difference, only_this_buyer)`;
// Charges the quote rightly leaves out, because its own kind of buyer doesn't pay them.
const addedSql = (differences: AdjustmentLists) => `
  ${adjustmentsSql(differences)}
   WHERE adj.quoted_for = o.owner_type::text AND adj.only_this_buyer
     AND NOT EXISTS (SELECT 1 FROM showroom_offer_charges c
                      WHERE c.offer_id = o.id AND c.code = adj.code)`;
const payableSql = (kinds: string, differences: AdjustmentLists) => `
  (SELECT coalesce(sum(greatest(0, c.amount_paise + coalesce(adj.difference, 0))), 0)
     FROM showroom_offer_charges c
     LEFT JOIN ${adjustmentsSql(differences)}
            ON adj.quoted_for = o.owner_type::text AND adj.code = c.code
    WHERE c.offer_id = o.id)
  + (SELECT coalesce(sum(adj.difference), 0) FROM ${addedSql(differences)})
  - (SELECT coalesce(sum(x.value_paise), 0) FROM showroom_offer_benefits x
      WHERE x.offer_id = o.id AND x.conditions IS NULL AND x.kind::text = ANY(${kinds}::text[]))`;
const INCLUDED = `
  (SELECT coalesce(sum(x.value_paise), 0) FROM showroom_offer_benefits x
    WHERE x.offer_id = o.id AND x.conditions IS NULL AND NOT (x.kind::text = ANY($7::text[])))`;

// Has every charge a buyer will pay ($10), as the evaluator judges it.
const COMPLETE = `
  (SELECT count(DISTINCT c.code) FROM showroom_offer_charges c
    WHERE c.offer_id = o.id AND c.code = ANY($10::text[]))
  + (SELECT count(*) FROM ${addedSql(CANDIDATE_LISTS)} AND adj.code = ANY($10::text[]))
  = cardinality($10::text[])`;

// A latitude band first (cheap), then the exact distance. One quote per showroom.
const SQL_CANDIDATES = `
  SELECT DISTINCT ON (s.id) ${SHOWROOM_COLUMNS}, ${OFFER_COLUMNS}, d.km,
         ${payableSql("$7", CANDIDATE_LISTS)} AS payable, ${INCLUDED} AS included,
         round(d.km::numeric, 1) AS shown_km, ${COMPLETE} AS complete
    FROM showroom_offers o
    JOIN showrooms s ON s.id = o.showroom_id AND s.is_active
    JOIN brands b ON b.id = s.brand_id
    CROSS JOIN LATERAL (SELECT ${DISTANCE_KM} AS km) d
   WHERE o.variant_id = $1
     AND ${visibleOffer("$5", "$9")}
     AND s.latitude BETWEEN $2 - $6::numeric AND $2 + $6::numeric
     AND d.km <= $4
     AND o.owner_type = ANY($16::owner_type[])
     -- Road tax and prices are a state's own: a quote from the next one isn't for this buyer.
     AND EXISTS (SELECT 1 FROM pincodes sp WHERE sp.pincode = s.pincode AND sp.state_code = $17)
   ORDER BY s.id, ${quoteForBuyer("o", "$11")}`;

// One fixed query per ranking (chosen by the validated enum, never built from input).
// Complete quotes first, then the ranking and its ties, exactly as rankOffers() orders them:
// otherwise the limit could cut the very quotes that belong at the top.
// The windows run over every candidate, before the limit: "lowest" means lowest, not lowest listed.
const EXTREMES = `
  count(*) FILTER (WHERE complete) OVER () AS complete_offers,
  min(payable) FILTER (WHERE complete) OVER () AS lowest_payable,
  max(payable) FILTER (WHERE complete) OVER () AS highest_payable,
  min(payable - included) FILTER (WHERE complete) OVER () AS lowest_value,
  min(shown_km) FILTER (WHERE complete) OVER () AS nearest_km,
  min(waiting_days) FILTER (WHERE complete) OVER () AS fewest_days`;
const offersNear = (by: string) => `
  SELECT *, count(*) OVER () AS total, ${EXTREMES} FROM (${SQL_CANDIDATES}) c
   ORDER BY complete DESC, ${by} shown_km, id COLLATE "C" LIMIT $8`;
const SQL_OFFERS_NEAR: Record<Ranking, string> = {
  value: offersNear("payable - included,"),
  price: offersNear("payable,"),
  distance: offersNear(""),
  delivery: offersNear("waiting_days NULLS LAST,"),
};

const SQL_OFFER_STATUS = `
  SELECT o.id AS "offerId", o.variant_id AS "variantId", s.name AS "showroomName",
         CASE WHEN o.withdrawn_at IS NOT NULL OR o.review = 'rejected' THEN 'withdrawn'
              WHEN s.is_active AND ${visibleOffer("$2", "$3")} THEN 'available'
              ELSE 'expired' END AS status
    FROM showroom_offers o JOIN showrooms s ON s.id = o.showroom_id
   WHERE o.id = $1 AND EXISTS (SELECT 1 FROM offer_reviews r
                                WHERE r.offer_id = o.id AND r.decision = 'approved')`;

const SQL_NEARBY = `
  SELECT ${SHOWROOM_COLUMNS}, round(d.km::numeric, 1)::float8 AS km,
         ARRAY(SELECT DISTINCT o.variant_id FROM showroom_offers o
                WHERE o.showroom_id = s.id AND ${visibleOffer("$1", "$5")}
                ORDER BY o.variant_id) AS "variantIds"
    FROM showrooms s
    JOIN brands b ON b.id = s.brand_id
    CROSS JOIN LATERAL (SELECT ${DISTANCE_KM} AS km) d
   WHERE s.is_active AND d.km <= $4
     AND EXISTS (SELECT 1 FROM pincodes sp WHERE sp.pincode = s.pincode AND sp.state_code = $6)
   ORDER BY d.km, s.id COLLATE "C" LIMIT $7`;

const SQL_SHOWROOM = `
  SELECT ${SHOWROOM_COLUMNS}
    FROM showrooms s JOIN brands b ON b.id = s.brand_id
   WHERE s.id = $1 AND s.is_active`;

const SQL_CURRENT_OFFERS = `
  SELECT ${OFFER_COLUMNS}
    FROM showroom_offers o
   WHERE o.showroom_id = $1 AND ${visibleOffer("$2", "$3")}
   ORDER BY o.variant_id, o.owner_type`;

// The latest few quotes per showroom up to asOf, for the same kind of buyer as the one shown ($1):
// what you'd have paid each time, with today's tax difference if they were for someone else.
const SQL_HISTORY = `
  SELECT showroom_id, valid_from, payable FROM (
    SELECT o.showroom_id, lower(o.valid_during) AS valid_from,
           ${payableSql("$4", ["$5", "$6", "$7", "$8"])} AS payable,
           row_number() OVER (PARTITION BY o.showroom_id ORDER BY lower(o.valid_during) DESC) AS n
      FROM showroom_offers shown
      JOIN showroom_offers o ON o.showroom_id = shown.showroom_id
                            AND o.owner_type = shown.owner_type
     WHERE shown.id = ANY($1::bigint[]) AND o.variant_id = $2 AND lower(o.valid_during) <= $3::date
       AND o.withdrawn_at IS NULL AND o.review = 'approved'
  ) h
  WHERE n <= ${String(HISTORY_POINTS)}
  ORDER BY showroom_id, valid_from`;

const SQL_PINCODE_LOCATION = `
  SELECT latitude, longitude, state_code AS "stateCode" FROM pincodes WHERE pincode = $1`;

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

  async findPincodeLocation(pincode: string): Promise<Origin | null> {
    const { rows } = await this.pool.query<{
      latitude: string | null;
      longitude: string | null;
      stateCode: string;
    }>(SQL_PINCODE_LOCATION, [pincode]);
    const row = rows[0];
    if (!row || row.latitude === null || row.longitude === null) return null;
    const { latitude, longitude, stateCode } = row;
    return { latitude: Number(latitude), longitude: Number(longitude), stateCode };
  }

  async findOffersNear(query: {
    variantId: string;
    origin: Origin;
    radiusKm: number;
    asOf: IsoDate;
    ranking: Ranking;
    required: string[];
    limit: number;
    ownerType: OwnerType;
    quotesFor: OwnerType[];
    differences: ChargeDifference[];
  }): Promise<{ offers: NearbyOffer[]; total: number; extremes: Extremes }> {
    const { differences } = query;
    const adjustments = [
      differences.map((one) => one.quotedFor),
      differences.map((one) => one.code),
      differences.map((one) => one.difference),
      differences.map((one) => one.onlyThisBuyer),
    ];
    const { rows } = await this.pool.query<
      ShowroomRow & OfferRow & ExtremesRow & { km: number; total: number }
    >(SQL_OFFERS_NEAR[query.ranking], [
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
      query.ownerType,
      ...adjustments,
      query.quotesFor,
      query.origin.stateCode,
    ]);
    const first = rows[0];
    if (!first) return { offers: [], total: 0, extremes: NO_EXTREMES };

    const offers = await withLines(this.pool, rows);
    const history = await this.history(
      rows.map((row) => row.offer_id),
      query.variantId,
      query.asOf,
      adjustments,
    );
    return {
      total: first.total,
      extremes: toExtremes(first),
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

  async findOfferStatus(offerId: number, today: IsoDate): Promise<OfferStatus | null> {
    const { rows } = await this.pool.query<OfferStatus>(SQL_OFFER_STATUS, [
      offerId,
      today,
      this.hideQuotesAfterDays,
    ]);
    return rows[0] ?? null;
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

  async findNearby(query: {
    origin: Origin;
    radiusKm: number;
    asOf: IsoDate;
    limit: number;
  }): Promise<ShowroomNearby[]> {
    const { latitude, longitude, stateCode } = query.origin;
    const { rows } = await this.pool.query<ShowroomRow & { km: number; variantIds: string[] }>(
      SQL_NEARBY,
      [
        ...[query.asOf, latitude, longitude, query.radiusKm],
        ...[this.hideQuotesAfterDays, stateCode, query.limit],
      ],
    );
    return rows.map((row) => ({
      showroom: toShowroom(row),
      distanceKm: row.km,
      variantIds: row.variantIds,
    }));
  }

  private async history(
    offerIds: number[],
    variantId: string,
    asOf: IsoDate,
    adjustments: unknown[],
  ): Promise<Map<string, OfferHistoryPoint[]>> {
    const { rows } = await this.pool.query<{
      showroom_id: string;
      valid_from: IsoDate;
      /** sum() of bigint is numeric, which pg returns as a string. */
      payable: string;
    }>(SQL_HISTORY, [offerIds, variantId, asOf, MONEY_OFF_KINDS, ...adjustments]);
    const byShowroom = new Map<string, OfferHistoryPoint[]>();
    for (const row of rows) {
      const points = byShowroom.get(row.showroom_id) ?? [];
      points.push({ validFrom: row.valid_from, payable: paise(Number(row.payable)) });
      byShowroom.set(row.showroom_id, points);
    }
    return byShowroom;
  }
}

// sum() of bigint is numeric, which pg returns as a string.
const numberOrNull = (value: string | null) => (value === null ? null : Number(value));
const priceOrNull = (value: string | null) =>
  value === null ? null : paise(Math.max(0, Number(value)));

function toExtremes(row: ExtremesRow): Extremes {
  return {
    completeOffers: row.complete_offers,
    lowestPayable: priceOrNull(row.lowest_payable),
    highestPayable: priceOrNull(row.highest_payable),
    lowestValuePrice: priceOrNull(row.lowest_value),
    nearestKm: numberOrNull(row.nearest_km),
    fewestWaitingDays: row.fewest_days,
  };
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
