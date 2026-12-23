/**
 * Seven problems found in the December 2026 review, each reproduced on real Postgres through
 * the production wiring (container.ts), with only the sign-in faked. (Per-buyer rate limits need no database: see app.test.ts.)
 */
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { loadConfig } from "./config/env.js";
import { createContainer } from "./container.js";
import { PostgresPersonalDataStore } from "./features/account/repositories/personal-data.pg-repository.js";
import { Database } from "./shared/database/database.js";
import { migrate, MIGRATIONS_DIR } from "./shared/database/migrator.js";
import { createPool } from "./shared/database/pool.js";
import { createLogger } from "./shared/logging/logger.js";
import type { OutboxDispatcher } from "./shared/outbox/outbox-dispatcher.js";
import { PostgresOutboxStore } from "./shared/outbox/outbox.js";
import { createTestDatabase, type TestDatabase } from "./shared/testing/database.js";
import { todayInIndia } from "./shared/utils/time.js";
import { bearer, fakeVerifier } from "./testing/test-app.js";

type Page = { data: { id: string; buyerName: string }[]; nextAfter: string | null };

const today = todayInIndia(new Date());
const tomorrow = todayInIndia(new Date(Date.now() + 86_400_000));

let database: TestDatabase;
let url: string;
let app: FastifyInstance;
let outbox: OutboxDispatcher;

beforeAll(async () => {
  database = await createTestDatabase();
  url = (database.pool as unknown as { options: { connectionString: string } }).options
    .connectionString;
  const config = loadConfig({
    DATABASE_URL: url,
    NODE_ENV: "test",
    LOG_LEVEL: "fatal",
    RATE_LIMIT_PER_MINUTE: "1000",
  });
  const logger = createLogger(config);
  const { outbox: dispatcher, ...dependencies } = createContainer(config, logger);
  outbox = dispatcher;
  app = await buildApp({ config, logger, ...dependencies, verifier: fakeVerifier });
});

afterAll(async () => {
  await app.close();
  await outbox.stop();
  await Database.disconnect();
  await database.drop();
});

const as = (token: string, method: "GET" | "POST" | "PUT" | "PATCH", path: string, body?: object) =>
  app.inject({
    method,
    url: path,
    headers: bearer(token),
    ...(body === undefined ? {} : { payload: body }),
  });

async function addEnquiry(userId: string, key: string): Promise<string> {
  const { rows } = await database.pool.query<{ id: string }>(
    `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                            preferred_contact, consented_at)
     VALUES ($1, $2, 'deccan-auto', 'thar-lx-4wd-at', 'Asha', '+919849012345', 'call', now())
     RETURNING id`,
    [userId, key],
  );
  return rows[0]?.id ?? "";
}

describe("inbox: every enquiry can be reached", () => {
  it("pages through 130 enquiries, some at the same instant, once each", async () => {
    await database.pool.query(
      `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                              preferred_contact, consented_at, created_at)
       SELECT 'page_' || g, 'page-key-' || g, 'deccan-auto', 'thar-lx-4wd-at', 'Buyer ' || g,
              '+919849012345', 'call', now(), now() - (g / 10) * interval '1 hour'
         FROM generate_series(1, 130) g`,
    );
    const names: string[] = [];
    let after: string | null = null;
    let pages = 0;
    do {
      const path: string = `/v1/admin/enquiries?status=new${after ? `&after=${after}` : ""}`;
      const page: Page = (await as("admin-token", "GET", path)).json<Page>();
      names.push(...page.data.map((enquiry) => enquiry.buyerName));
      after = page.nextAfter;
      pages += 1;
      // One arriving while the admin reads must not repeat or hide any.
      if (pages === 1) await addEnquiry("page_late", "page-key-late");
    } while (after !== null);

    expect(pages).toBe(3);
    expect(names).toHaveLength(130);
    expect(new Set(names).size).toBe(130);
  });

  it("refuses a malformed `after`", async () => {
    const response = await as("admin-token", "GET", "/v1/admin/enquiries?after=abc");
    expect(response.statusCode).toBe(400);
  });
});

describe("migrations", () => {
  const onOneConnection = async <T>(work: (pool: Pool) => Promise<T>) => {
    const pool = createPool({ connectionString: url, max: 1 });
    try {
      return await work(pool);
    } finally {
      await pool.end();
    }
  };

  it("may run longer than the 5 s limit on requests, which then applies again", async () => {
    const directory = await mkdtemp(join(tmpdir(), "fq-migrations-"));
    try {
      await cp(MIGRATIONS_DIR, directory, { recursive: true });
      await writeFile(join(directory, "9001_slow.sql"), "SELECT pg_sleep(6);");
      await onOneConnection(async (pool) => {
        await expect(migrate(pool, directory)).resolves.toEqual(["9001"]);
        const { rows } = await pool.query<{ statement: string; lock: string }>(
          "SELECT current_setting('statement_timeout') AS statement, current_setting('lock_timeout') AS lock",
        );
        expect(rows[0]).toEqual({ statement: "5s", lock: "0" });
      });
    } finally {
      await rm(directory, { recursive: true });
    }
  });

  it("wait for another deploy that is migrating, instead of failing", async () => {
    const other = await database.pool.connect();
    await other.query("SELECT pg_advisory_lock(727001)");
    const finished = new Promise((resolve) => setTimeout(resolve, 6_000)).then(() =>
      other.query("SELECT pg_advisory_unlock(727001)"),
    );
    try {
      await expect(onOneConnection((pool) => migrate(pool))).resolves.toEqual([]);
    } finally {
      await finished;
      other.release();
    }
  });
});

describe("catalogue", () => {
  const car = { model: "Tharr", name: "Base", fuel: "petrol", transmission: "manual" };
  const names = async () => {
    const { rows } = await database.pool.query<{ name: string }>(
      "SELECT name FROM brands UNION ALL SELECT name FROM models ORDER BY name",
    );
    return rows.map((row) => row.name);
  };

  it("a refused save leaves no brand or model behind", async () => {
    const before = await names();
    const duplicate = await as("admin-token", "POST", "/v1/admin/variants", {
      ...car,
      id: "thar-lx-4wd-at",
      brand: "Mahindraa",
    });
    const missing = await as("admin-token", "PUT", "/v1/admin/showrooms/no-such-showroom", {
      brand: "Hyundaii",
      name: "Test Motors",
      address: "Plot 1, Main Road",
      area: "Kondapur",
      pincode: "500084",
      phone: "+914023456789",
    });
    expect([duplicate.statusCode, missing.statusCode]).toEqual([409, 404]);
    expect(await names()).toEqual(before);
  });

  it("a new car is listed and found at once, even if someone looked for it just before", async () => {
    const price = "/v1/fair-price?variantId=scorpio-n-z8&pincode=500084";
    const code = async () => (await as("user-token", "GET", price)).json<{ code: string }>().code;
    await as("user-token", "GET", "/v1/variants");
    expect(await code()).toBe("variant_not_found");

    const added = await as("admin-token", "POST", "/v1/admin/variants", {
      ...car,
      id: "scorpio-n-z8",
      brand: "Mahindra",
      model: "Scorpio N",
      name: "Z8",
    });
    expect(added.statusCode).toBe(201);

    const list = await as("user-token", "GET", "/v1/variants");
    expect(list.body).toContain("scorpio-n-z8");
    expect(list.headers["cache-control"]).toBe("no-store");
    expect(await code()).not.toBe("variant_not_found"); // known now; it only has no price yet
  });
});

describe("data export", () => {
  it("uses one database connection, however many tables there are", async () => {
    await addEnquiry("user_export", "export-key-1");
    const pool = createPool({ connectionString: url, max: 10 });
    try {
      const records = await new PostgresPersonalDataStore(pool).export("user_export");
      expect(records.enquiries).toHaveLength(1);
      expect(records).toHaveProperty("showroom_offers_entered_by_you", []);
      expect(pool.totalCount).toBe(1);
    } finally {
      await pool.end();
    }
  });
});

describe("notifications are not lost", () => {
  const sent = (id: string) =>
    as("admin-token", "PATCH", `/v1/admin/enquiries/${id}`, { status: "sent" });
  const count = async (kind: string) =>
    (await as("user-token", "GET", "/v1/notifications"))
      .json<{ data: { kind: string }[] }>()
      .data.filter((n) => n.kind === kind).length;
  const makeRetriesDue = () =>
    database.pool.query(
      "UPDATE outbox_events SET next_attempt_at = now() WHERE delivered_at IS NULL",
    );
  /** Notifications can't be saved while `work` runs. */
  const whileFailing = async <T>(work: () => Promise<T>): Promise<T> => {
    await database.pool.query("ALTER TABLE notifications RENAME TO notifications_down");
    try {
      return await work();
    } finally {
      await outbox.idle();
      await database.pool.query("ALTER TABLE notifications_down RENAME TO notifications");
    }
  };
  const deliver = async () => {
    outbox.wake();
    await outbox.idle();
  };

  it("an enquiry update that couldn't be saved arrives later, once", async () => {
    const id = await addEnquiry("user_buyer", "lost-key-1");
    expect((await whileFailing(() => sent(id))).statusCode).toBe(200);
    expect(await count("enquiry_update")).toBe(0);

    await makeRetriesDue();
    await deliver();
    await deliver();
    expect(await count("enquiry_update")).toBe(1);
  });

  it("a new quote's alert that couldn't be saved arrives later", async () => {
    await database.pool.query(
      `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise)
       VALUES ('user_buyer', 'thar-lx-4wd-at', '500084', 'individual', 'cash', 100, 200)`,
    );
    const quote = {
      showroomId: "deccan-auto",
      variantId: "thar-lx-4wd-at",
      effectiveFrom: tomorrow,
      source: "dealer_quote",
      confirmUnusual: true, // token amounts
      collectedOn: today,
      charges: ["ex_showroom", "road_tax", "registration", "insurance"].map((code) => ({
        code,
        amountPaise: 100_000,
      })),
    };
    const published = await whileFailing(() =>
      as("admin-token", "POST", "/v1/admin/showroom-offers", quote),
    );
    expect(published.statusCode, published.body).toBe(201);
    expect(await count("new_quote")).toBe(0);

    // Held until its day begins in India, so a retry can't be due before that either.
    const { rows } = await database.pool.query<{ day: string; time: string }>(
      `SELECT to_char(next_attempt_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day,
              to_char(next_attempt_at AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') AS time
         FROM outbox_events WHERE kind = 'showroom.offer_published' AND delivered_at IS NULL`,
    );
    expect(rows).toEqual([{ day: tomorrow, time: "00:00" }]);
    await deliver();
    expect(await count("new_quote")).toBe(0);

    // The day arrives, but the first try fails.
    await database.pool.query(
      `UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'test: a day passes'
        WHERE showroom_id = 'deccan-auto' AND variant_id = 'thar-lx-4wd-at'
          AND valid_during @> $1::date`,
      [today],
    );
    const { id } = published.json<{ id: number }>();
    const startOn = (from: string) =>
      database.pool.query(
        "UPDATE showroom_offers SET valid_during = daterange($2::date, NULL) WHERE id = $1",
        [id, from],
      );
    await startOn(today);
    await makeRetriesDue();
    await whileFailing(deliver);
    expect(await count("new_quote")).toBe(0);
    await makeRetriesDue();
    await deliver();
    expect(await count("new_quote")).toBe(1);
  });

  it("never alerts about a quote the showrooms page wouldn't show", async () => {
    const publishOne = async (showroomId: string) => {
      const response = await as("admin-token", "POST", "/v1/admin/showroom-offers", {
        showroomId,
        variantId: "thar-lx-4wd-at",
        effectiveFrom: tomorrow,
        source: "dealer_quote",
        confirmUnusual: true,
        collectedOn: today,
        charges: ["ex_showroom", "road_tax", "registration", "insurance"].map((code) => ({
          code,
          amountPaise: 100_000,
        })),
      });
      expect(response.statusCode, response.body).toBe(201);
      return response.json<{ id: number }>().id;
    };
    const before = await count("new_quote");
    await publishOne("city-motors"); // delivered early: not in force yet
    const old = await publishOne("metro-motors");
    await database.pool.query(
      "UPDATE showroom_offers SET collected_on = collected_on - 200 WHERE id = $1",
      [old],
    );
    await makeRetriesDue();
    await deliver();
    expect(await count("new_quote")).toBe(before);
  });

  it("a corrected quote that hasn't started is announced on its day, in the wrong one's place", async () => {
    const quote = {
      source: "dealer_quote",
      confirmUnusual: true,
      collectedOn: today,
      charges: ["ex_showroom", "road_tax", "registration", "insurance"].map((code) => ({
        code,
        amountPaise: 200_000,
      })),
    };
    const { rows } = await database.pool.query<{ id: number }>(
      `SELECT id FROM showroom_offers WHERE showroom_id = 'city-motors' AND withdrawn_at IS NULL
          AND lower(valid_during) = $1::date`,
      [tomorrow],
    );
    const path = `/v1/admin/showroom-offers/${String(rows[0]?.id)}/correct`;
    const corrected = await as("admin-token", "POST", path, { ...quote, reason: "Typo" });
    expect(corrected.statusCode, corrected.body).toBeLessThan(300);
    const { id } = corrected.json<{ id: number }>();
    const waiting = await database.pool.query(
      `SELECT 1 FROM outbox_events WHERE (payload->>'offerId')::bigint = $1
          AND delivered_at IS NULL AND next_attempt_at > now()`,
      [id],
    );
    expect(waiting.rowCount).toBe(1);
  });

  it("a status change that is refused stores no event", async () => {
    const id = await addEnquiry("user_buyer", "lost-key-2");
    await sent(id);
    const events = async () =>
      (
        await database.pool.query("SELECT 1 FROM outbox_events WHERE payload->>'enquiryId' = $1", [
          id,
        ])
      ).rowCount;
    expect((await sent(id)).statusCode).toBe(409);
    expect(await events()).toBe(1);
    await outbox.idle();
  });

  it("two processes never take the same event", async () => {
    await database.pool.query(
      `INSERT INTO outbox_events (kind, payload) SELECT 'test.event', '{}' FROM generate_series(1, 20)`,
    );
    const second = createPool({ connectionString: url });
    try {
      const first = new PostgresOutboxStore(database.pool);
      const other = new PostgresOutboxStore(second);
      const claimed = await Promise.all(
        Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? first : other).claimNext()),
      );
      const ids = claimed.flatMap((event) => (event ? [event.id] : []));
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeGreaterThan(0);
    } finally {
      await second.end();
    }
  });
});
