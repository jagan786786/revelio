/**
 * What the market figures are made from: a showroom's reviewed quote, or a purchase a buyer told us
 * about. The features that own them announce every change here and answer what one is NOW, so the
 * figures never depend on what an event said or on the order events arrive in.
 */
import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { z } from "zod";
import { addToOutbox } from "../outbox/outbox.js";
import type { IsoDate } from "../utils/types.js";
import type { Benefit, Charge } from "./benefits.js";
import type { InsuranceDetails } from "./insurance-package.js";
import type { OwnerType, PaymentMode } from "./purchase.js";

export const MARKET_SOURCE_TYPES = ["showroom_offer", "purchase_report"] as const;
export type MarketSourceType = (typeof MARKET_SOURCE_TYPES)[number];
export type MarketSourceRef = { sourceType: MarketSourceType; sourceId: string };

export const MARKET_SOURCE_CHANGED = "market.source_changed";
export const marketSourceChangedEvent = z.object({
  eventId: z.uuid(),
  sourceType: z.enum(MARKET_SOURCE_TYPES),
  sourceId: z.string().min(1),
  version: z.number().int().positive(),
});

const SQL_LOCK_SOURCE = `
  SELECT pg_advisory_xact_lock(hashtextextended('market-source:' || $1 || ':' || $2, 0))`;
/** Whoever changes a source, and whoever works it into the figures, take turns. */
export const lockMarketSource = ({ sourceType, sourceId }: MarketSourceRef, client: PoolClient) =>
  client.query(SQL_LOCK_SOURCE, [sourceType, sourceId]);

// Not one that has caught up already: a purchase that is taken back does so on this transaction.
const SQL_STALE = `
  UPDATE market_observations SET is_stale = true
   WHERE source_type = $1 AND source_id = $2 AND is_current AND (source_version < $3 OR $4)`;
// A correction is the same quote: where and whose it was is already written down with an earlier version.
const SQL_INHERIT = `
  WITH RECURSIVE versions AS (
    SELECT id, replaces_id, 0 AS back FROM showroom_offers WHERE id = $1::bigint
    UNION ALL
    SELECT o.id, o.replaces_id, v.back + 1 FROM showroom_offers o JOIN versions v ON o.id = v.replaces_id
  )
  INSERT INTO market_origins (source_type, source_id, rto_code, dealer_id, dealer_certain)
  SELECT m.source_type, $1::text, m.rto_code, m.dealer_id, m.dealer_certain
    FROM versions v JOIN market_origins m
      ON m.source_type = 'showroom_offer' AND m.source_id = v.id::text
   ORDER BY v.back LIMIT 1
  ON CONFLICT (source_type, source_id) DO NOTHING`;
/** `day`: when it was quoted or bought. The dealer had asked for the showroom by then: certain. */
const hadIt = (day: string) =>
  `coalesce((b.created_at AT TIME ZONE 'Asia/Kolkata')::date <= ${day}, false)`;
const SQL_OFFER_ORIGIN = `
  INSERT INTO market_origins (source_type, source_id, rto_code, dealer_id, dealer_certain)
  SELECT 'showroom_offer', x.id::text, p.rto_code, b.dealer_id, ${hadIt("x.collected_on")}
    FROM showroom_offers x
    JOIN showrooms s ON s.id = x.showroom_id
    JOIN pincodes p ON p.pincode = s.pincode
    LEFT JOIN (dealer_branches b JOIN dealers d ON d.id = b.dealer_id AND d.deleted_at IS NULL)
      ON b.showroom_id = x.showroom_id AND b.status = 'approved'
   WHERE x.id::text = $1
  ON CONFLICT (source_type, source_id) DO NOTHING`;
/** SQL, for a purchase `x`: whose private offer the buyer accepted, whoever has the showroom now. */
const acceptedFrom = (x: string) => `(SELECT c.dealer_id FROM quote_requests q
    JOIN request_branches t ON t.id = q.selected_id
    JOIN dealer_branches c ON c.id = t.branch_id WHERE q.id = ${x}.request_id)`;
/**
 * SQL, for a purchase `x`: the dealer who sold the car and wrote the invoice. What its approval decided;
 * before that, as it was accepted or first recorded. Nobody known by then: whoever has the showroom now.
 */
export const sellerSql = (x: string) => `coalesce(${x}.seller_dealer_id, ${acceptedFrom(x)},
    (SELECT o.dealer_id FROM market_origins o
      WHERE o.source_type = 'purchase_report' AND o.source_id = ${x}.id::text),
    (SELECT b.dealer_id FROM dealer_branches b JOIN dealers d ON d.id = b.dealer_id
      WHERE b.showroom_id = ${x}.showroom_id AND b.status = 'approved' AND d.deleted_at IS NULL))`;
// The seller of its approval, not a second look: the showroom may have changed hands in between.
const SQL_PURCHASE_ORIGIN = `
  INSERT INTO market_origins (source_type, source_id, rto_code, dealer_id, dealer_certain)
  SELECT 'purchase_report', x.id::text, p.rto_code, a.dealer_id,
         a.dealer_id IS NOT NULL
           AND (a.dealer_id = ${acceptedFrom("x")} IS TRUE
                OR EXISTS (SELECT 1 FROM dealer_branches b
                            WHERE b.showroom_id = x.showroom_id AND b.dealer_id = a.dealer_id
                              AND ${hadIt("coalesce(x.invoice_date, x.bought_on)")}))
    FROM purchase_reports x
    JOIN showrooms s ON s.id = x.showroom_id
    JOIN pincodes p ON p.pincode = s.pincode
    CROSS JOIN LATERAL (SELECT ${sellerSql("x")} AS dealer_id) a
   WHERE x.id::text = $1
  ON CONFLICT (source_type, source_id) DO NOTHING`;
const SQL_ORIGIN: Readonly<Record<MarketSourceType, readonly string[]>> = {
  showroom_offer: [SQL_INHERIT, SQL_OFFER_ORIGIN],
  purchase_report: [SQL_PURCHASE_ORIGIN],
};

/**
 * On the transaction of the change: it was reviewed, corrected or withdrawn. From its commit on, no
 * figure that rests on the old state is shown; the event has it worked out again.
 *
 * `sameVersion`: the source is as it was, but whether it counts has changed.
 */
export async function announceMarketSource(
  client: PoolClient,
  { sourceType, sourceId, version }: MarketSourceRef & { version: number },
  { sameVersion = false } = {},
): Promise<void> {
  await lockMarketSource({ sourceType, sourceId }, client);
  await client.query(SQL_STALE, [sourceType, sourceId, version, sameVersion]);
  for (const sql of SQL_ORIGIN[sourceType]) await client.query(sql, [sourceId]);
  await addToOutbox(client, {
    kind: MARKET_SOURCE_CHANGED,
    payload: { eventId: randomUUID(), sourceType, sourceId, version },
  });
}

/** A dealer's claim on a showroom was approved: which showrooms are independent may have changed. */
export const SHOWROOM_LINKED = "market.showroom_linked";
export const showroomLinkedEvent = z.object({ showroomId: z.string().min(1) });
export const announceShowroomLinked = (client: PoolClient, showroomId: string): Promise<void> =>
  addToOutbox(client, { kind: SHOWROOM_LINKED, payload: { showroomId } });

/** An RTO now belongs to another city. */
export const PLACE_RENAMED = "market.place_renamed";
export const placeRenamedEvent = z.object({ rtoCode: z.string().min(1) });
export const announcePlaceRenamed = (client: PoolClient, rtoCode: string): Promise<void> =>
  addToOutbox(client, { kind: PLACE_RENAMED, payload: { rtoCode } });

/** A source as it is now. Never says who a buyer is, or where the evidence is kept. */
export type MarketRecord = MarketSourceRef & {
  /** Goes up with every change. */
  version: number;
  status: "approved" | "unreviewed" | "rejected" | "withdrawn";
  /** The one this corrects: what was known about that still holds. */
  replacesId: string | null;
  /** The dealer it was agreed with, where the source itself says so. */
  dealerId: string | null;
  /** Who entered it, so that they don't judge it themselves. */
  enteredBy: string;
  /** Where the showroom is now. */
  rtoCode: string;
  showroomId: string;
  variantId: string;
  ownerType: OwnerType;
  paymentMode: PaymentMode;
  /** Where and when the charges are for: they decide which ones there must be. */
  pincode: string;
  pricedOn: IsoDate;
  /** The day in India that it counts for. */
  observedOn: IsoDate;
  charges: Charge[];
  benefits: Benefit[];
  waitingDays: number | null;
  deliveryDays: number | null;
  insurance: InsuranceDetails | null;
  /** Purchases: the quote that was accepted. `confirmed`: it is known to be that showroom's. */
  quote: {
    charges: Charge[];
    benefits: Benefit[];
    quotedOn: IsoDate;
    confirmed: boolean;
  } | null;
};

/** PORT: met by the feature that owns the source (container.ts). */
export type MarketSource = {
  read(db: Pool | PoolClient, sourceId: string): Promise<MarketRecord | null>;
  /** Ids of everything that was ever decided on, in order, after `after`. */
  list(db: Pool, after: string | null, limit: number): Promise<string[]>;
};

/** SQL for the city of an RTO `r`: 'TG-Hyderabad'. */
export const CITY_SQL = `r.state_code || '-' || coalesce(r.city, r.district)`;
