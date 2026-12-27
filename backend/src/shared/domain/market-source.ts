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

/** On the transaction of the change: it was reviewed, corrected or withdrawn. */
export const announceMarketSource = (
  client: PoolClient,
  { sourceType, sourceId, version }: MarketSourceRef & { version: number },
): Promise<void> =>
  addToOutbox(client, {
    kind: MARKET_SOURCE_CHANGED,
    payload: { eventId: randomUUID(), sourceType, sourceId, version },
  });

/** A source as it is now. Never says who a buyer is, or where the evidence is kept. */
export type MarketRecord = MarketSourceRef & {
  /** Goes up with every change. */
  version: number;
  status: "approved" | "unreviewed" | "rejected" | "withdrawn";
  /** Who entered it, so that they don't judge it themselves. */
  enteredBy: string;
  city: string;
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
  /** Purchases: the quote that was accepted. */
  quote: { charges: Charge[]; benefits: Benefit[]; quotedOn: IsoDate } | null;
};

/** PORT: met by the feature that owns the source (container.ts). */
export type MarketSource = {
  read(db: Pool | PoolClient, sourceId: string): Promise<MarketRecord | null>;
  /** Ids of everything that was ever decided on, in order, after `after`. */
  list(db: Pool, after: string | null, limit: number): Promise<string[]>;
};

/** SQL for the city of a pincode `p` in RTO `r`: 'TG-Hyderabad'. */
export const CITY_SQL = `r.state_code || '-' || coalesce(r.city, r.district)`;
