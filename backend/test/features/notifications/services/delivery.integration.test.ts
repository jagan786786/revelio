import { beforeEach, describe, expect, it } from "vitest";
import { createPool } from "../../../../src/shared/database/pool.js";
import { PostgresOutboxStore } from "../../../../src/shared/outbox/outbox.js";
import { todayInIndia } from "../../../../src/shared/utils/time.js";
import { bearer } from "../../../../src/testing/test-app.js";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let database: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  database = await createIntegrationApp();
  return database.close;
});

const as = (token: string, method: "GET" | "POST" | "PUT" | "PATCH", path: string, body?: object) =>
  database.app.inject({
    method,
    url: path,
    headers: bearer(token),
    ...(body === undefined ? {} : { payload: body }),
  });

const today = todayInIndia(new Date());
const tomorrow = todayInIndia(new Date(Date.now() + 86_400_000));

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
      await database.outbox.idle();
      await database.pool.query("ALTER TABLE notifications_down RENAME TO notifications");
    }
  };
  const deliver = async () => {
    database.outbox.wake();
    await database.outbox.idle();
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
    const published = await as("admin-token", "POST", "/v1/admin/showroom-offers", quote);
    expect(published.statusCode, published.body).toBe(201);
    const { id } = published.json<{ id: number }>();
    await whileFailing(() => database.approve(id));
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
      const { id } = response.json<{ id: number }>();
      await database.approve(id);
      return id;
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

  describe("corrections", () => {
    const quote = (paise: number) => ({
      source: "dealer_quote",
      confirmUnusual: true,
      collectedOn: today,
      charges: ["ex_showroom", "road_tax", "registration", "insurance"].map((code) => ({
        code,
        amountPaise: paise,
      })),
    });
    beforeEach(() =>
      database.pool.query(
        `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise)
         VALUES ('user_buyer', 'thar-lx-4wd-at', '500084', 'individual', 'cash', 100, 200)`,
      ),
    );
    const publish = async (showroomId: string, effectiveFrom: string) => {
      const wrong = await as("admin-token", "POST", "/v1/admin/showroom-offers", {
        ...quote(100_000),
        showroomId,
        variantId: "thar-lx-4wd-at",
        effectiveFrom,
      });
      expect(wrong.statusCode, wrong.body).toBe(201);
      const { id } = wrong.json<{ id: number }>();
      await database.approve(id);
      return id;
    };
    const correct = async (id: number) => {
      const path = `/v1/admin/showroom-offers/${String(id)}/correct`;
      const right = await as("admin-token", "POST", path, { ...quote(200_000), reason: "Typo" });
      expect(right.statusCode, right.body).toBe(201);
      const corrected = right.json<{ id: number }>().id;
      await database.approve(corrected);
      return corrected;
    };
    /** Which of these quotes the buyer was told about. */
    const told = async (...ids: number[]) => {
      const { rows } = await database.pool.query<{ key: string }>(
        `SELECT dedupe_key AS key FROM notifications
          WHERE user_id = 'user_buyer' AND dedupe_key = ANY($1::text[])`,
        [ids.map((id) => `new_quote:${String(id)}`)],
      );
      return rows.map((row) => Number(row.key.split(":")[1]));
    };

    it("one that hasn't started is announced on its day, in the wrong one's place", async () => {
      const right = await correct(await publish("metro-motors", tomorrow));
      const { rows } = await database.pool.query(
        `SELECT to_char(due_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day
           FROM outbox_events WHERE (payload->>'offerId')::bigint = $1`,
        [right],
      );
      expect(rows).toEqual([{ day: tomorrow }]);
    });

    it("a buyer who was told about the wrong one isn't told again", async () => {
      const wrong = await publish("kukatpally-auto", today);
      await deliver();
      expect(await told(wrong)).toEqual([wrong]);
      const right = await correct(wrong);
      await deliver();
      expect(await told(wrong, right)).toEqual([wrong]);
    });

    it("a buyer the wrong one never reached is told about the right one", async () => {
      // Corrected before its alert went out: that finds the wrong one withdrawn and says nothing.
      const wrong = await whileFailing(() => publish("lakshmi-motors", today));
      const right = await correct(wrong);
      await makeRetriesDue();
      await deliver();
      expect(await told(wrong, right)).toEqual([right]);
    });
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
    await database.outbox.idle();
  });

  it("two processes never take the same event", async () => {
    await database.pool.query(
      `INSERT INTO outbox_events (kind, payload) SELECT 'test.event', '{}' FROM generate_series(1, 20)`,
    );
    const second = createPool({ connectionString: database.url });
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
