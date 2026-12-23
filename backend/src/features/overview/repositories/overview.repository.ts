/**
 * REPOSITORY (interface + Postgres): what needs an admin's attention. Each part is one query
 * that returns the first few items and how many there are in all.
 */
import type { Pool } from "pg";
import { MAX_ATTEMPTS } from "../../../shared/outbox/outbox.js";
import type { IsoDate } from "../../../shared/utils/types.js";

/** The first few, and the full count. */
export type Attention<T> = { total: number; items: T[] };

export type OldQuote = {
  id: number;
  showroomId: string;
  showroomName: string;
  variantName: string;
  collectedOn: IsoDate;
};

export type Overview = {
  newEnquiries: { total: number; oldestAt: Date | null };
  /** Collected long ago but still shown to buyers. */
  oldQuotes: Attention<OldQuote>;
  /** So old that buyers no longer see them. */
  hiddenQuotes: Attention<OldQuote>;
  showroomsWithoutQuote: Attention<{ id: string; name: string; area: string }>;
  carsWithoutPrice: Attention<{ id: string; name: string }>;
  /** Stored notifications and alerts that kept failing. */
  undelivered: number;
};

export interface OverviewRepository {
  get(today: IsoDate, age: { oldAfterDays: number; hiddenAfterDays: number }): Promise<Overview>;
}

const SHOWN = 5;

const SQL_NEW_ENQUIRIES = `
  SELECT count(*)::int AS total, min(created_at) AS "oldestAt"
    FROM enquiries WHERE status = 'new' AND deleted_at IS NULL`;

// Live quotes today, collected more than $2 and at most $3 days ago (null = any number).
const SQL_QUOTES_BY_AGE = `
  SELECT o.id, o.showroom_id AS "showroomId", s.name AS "showroomName",
         concat_ws(' ', b.name, m.name, v.name) AS "variantName",
         o.collected_on AS "collectedOn", count(*) OVER ()::int AS total
    FROM showroom_offers o
    JOIN showrooms s ON s.id = o.showroom_id AND s.is_active
    JOIN variants v ON v.id = o.variant_id AND v.is_active
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE o.withdrawn_at IS NULL AND o.valid_during @> $1::date
     AND $1::date - o.collected_on > $2::int
     AND ($3::int IS NULL OR $1::date - o.collected_on <= $3)
   ORDER BY o.collected_on, o.id
   LIMIT $4`;

const SQL_SHOWROOMS_WITHOUT_QUOTE = `
  SELECT s.id, s.name, s.area, count(*) OVER ()::int AS total
    FROM showrooms s
   WHERE s.is_active
     AND NOT EXISTS (SELECT 1 FROM showroom_offers o
                      WHERE o.showroom_id = s.id AND o.withdrawn_at IS NULL
                        AND o.valid_during @> $1::date)
   ORDER BY s.name
   LIMIT $2`;

const SQL_CARS_WITHOUT_PRICE = `
  SELECT v.id, concat_ws(' ', b.name, m.name, v.name) AS name, count(*) OVER ()::int AS total
    FROM variants v
    JOIN models m ON m.id = v.model_id
    JOIN brands b ON b.id = m.brand_id
   WHERE v.is_active
     AND NOT EXISTS (SELECT 1 FROM ex_showroom_prices p
                      WHERE p.variant_id = v.id AND p.withdrawn_at IS NULL
                        AND p.valid_during @> $1::date)
   ORDER BY name
   LIMIT $2`;

const SQL_UNDELIVERED = `
  SELECT count(*)::int AS total FROM outbox_events WHERE delivered_at IS NULL AND attempts >= $1`;

export class PostgresOverviewRepository implements OverviewRepository {
  constructor(private readonly pool: Pool) {}

  /** One query after another: this page is refreshed often and shouldn't take several connections. */
  async get(today: IsoDate, age: { oldAfterDays: number; hiddenAfterDays: number }) {
    const { oldAfterDays, hiddenAfterDays } = age;
    const enquiries = await this.pool.query<Overview["newEnquiries"]>(SQL_NEW_ENQUIRIES);
    const old = await this.pool.query<OldQuote & Total>(SQL_QUOTES_BY_AGE, [
      today,
      oldAfterDays,
      hiddenAfterDays,
      SHOWN,
    ]);
    const hidden = await this.pool.query<OldQuote & Total>(SQL_QUOTES_BY_AGE, [
      today,
      hiddenAfterDays,
      null,
      SHOWN,
    ]);
    const showrooms = await this.pool.query<{ id: string; name: string; area: string } & Total>(
      SQL_SHOWROOMS_WITHOUT_QUOTE,
      [today, SHOWN],
    );
    const cars = await this.pool.query<{ id: string; name: string } & Total>(
      SQL_CARS_WITHOUT_PRICE,
      [today, SHOWN],
    );
    const undelivered = await this.pool.query<Total>(SQL_UNDELIVERED, [MAX_ATTEMPTS]);
    return {
      newEnquiries: enquiries.rows[0] ?? { total: 0, oldestAt: null },
      oldQuotes: attention(old.rows),
      hiddenQuotes: attention(hidden.rows),
      showroomsWithoutQuote: attention(showrooms.rows),
      carsWithoutPrice: attention(cars.rows),
      undelivered: undelivered.rows[0]?.total ?? 0,
    };
  }
}

type Total = { total: number };

function attention<T extends Total>(rows: T[]): Attention<Omit<T, "total">> {
  return { total: rows[0]?.total ?? 0, items: rows.map(({ total: _total, ...item }) => item) };
}
