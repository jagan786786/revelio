/**
 * The new features against real Postgres (migrated and seeded): constraints, upserts,
 * concurrency between two processes, the new-quote fan-out SQL, and that the personal-data
 * list covers every table holding a user id.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  AUTHORED_TABLES,
  ERASED_AUTHOR,
  PERSONAL_DATA_TABLES,
  PostgresPersonalDataStore,
} from "./features/account/repositories/personal-data.pg-repository.js";
import { PostgresCatalogueRepository } from "./features/catalogue/repositories/catalogue.pg-repository.js";
import type { StatusMove } from "./features/enquiries/models/enquiry.model.js";
import { PostgresEnquiryRepository } from "./features/enquiries/repositories/enquiry.pg-repository.js";
import { PostgresNotificationRepository } from "./features/notifications/repositories/notification.pg-repository.js";
import { PostgresPriceCheckRepository } from "./features/price-checks/repositories/price-check.pg-repository.js";
import { lockOpenAccounts } from "./shared/database/open-account.js";
import { createPool } from "./shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "./shared/testing/database.js";

const move = { to: "sent", from: ["new"], closeReason: null, by: "admin" } satisfies StatusMove;

describe("admin, history, notifications and privacy on real Postgres", () => {
  let database: TestDatabase;
  let url: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    url = (database.pool as unknown as { options: { connectionString: string } }).options
      .connectionString;
  });
  afterAll(async () => {
    await database.drop();
  });

  const showroom = {
    id: "metro-motors-miyapur",
    brand: "Mahindra",
    name: "Metro Motors",
    address: "Plot 12, Miyapur X Roads",
    area: "Miyapur",
    pincode: "500049",
    latitude: null,
    longitude: null,
    phone: "+914023456789",
    whatsapp: null,
    email: null,
    website: null,
    openingHours: null,
    isActive: true,
  };

  it("catalogue: adds a showroom at its pincode's centre, once, even from two processes", async () => {
    const second = createPool({ connectionString: url });
    try {
      const [a, b] = await Promise.all([
        new PostgresCatalogueRepository(database.pool).createShowroom(showroom, "admin"),
        new PostgresCatalogueRepository(second).createShowroom(showroom, "admin"),
      ]);
      const outcomes = [a, b].map((r) => (r.ok ? "created" : r.reason)).sort();
      expect(outcomes).toEqual(["created", "exists"]);
      const created = [a, b].find((r) => r.ok);
      expect(created?.ok && created.showroom.latitude).toBeCloseTo(17.4968);
    } finally {
      await second.end();
    }
    const catalogue = new PostgresCatalogueRepository(database.pool);
    expect(
      await catalogue.replaceShowroom({ ...showroom, isActive: false }, null, "admin"),
    ).toMatchObject({
      ok: true,
    });
    expect(
      await catalogue.createShowroom({ ...showroom, id: "x-1", pincode: "999999" }, "admin"),
    ).toEqual({
      ok: false,
      reason: "unknown_pincode",
    });
    const listed = (await catalogue.listShowrooms()).find((s) => s.id === showroom.id);
    expect(listed?.isActive).toBe(false);
  });

  it("catalogue: adds a car, creating its brand and model, and refuses a duplicate", async () => {
    const catalogue = new PostgresCatalogueRepository(database.pool);
    const car = {
      id: "roxx-mx1",
      brand: "Mahindra",
      model: "Thar Roxx",
      name: "MX1",
      fuel: "diesel",
      transmission: "manual",
    } as const;
    expect(await catalogue.createVariant(car, "admin")).toBe(true);
    expect(await catalogue.createVariant({ ...car, id: "roxx-mx1-again" }, "admin")).toBe(false);
  });

  it("inbox: of two admins moving the same enquiry at once, exactly one wins", async () => {
    const { rows } = await database.pool.query<{ id: string }>(
      `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                              preferred_contact, consented_at)
       VALUES ('user_race2', 'race-key-0001', 'deccan-auto', 'thar-lx-4wd-at', 'Sai', '+919849012345', 'call', now())
       RETURNING id`,
    );
    const id = rows[0]?.id ?? "";
    const second = createPool({ connectionString: url });
    try {
      const results = await Promise.all([
        new PostgresEnquiryRepository(database.pool).changeStatus(id, move),
        new PostgresEnquiryRepository(second).changeStatus(id, move),
      ]);
      expect(results.map((r) => r.outcome).sort()).toEqual(["changed", "not_allowed"]);
    } finally {
      await second.end();
    }
    const inbox = await new PostgresEnquiryRepository(database.pool).listAll(
      { status: "sent", search: null, showroomId: null },
      null,
      10,
    );
    expect(inbox.find((e) => e.id === id)).toMatchObject({ showroomName: "Deccan Auto" });
  });

  it("price checks: the same inputs from two processes make one row", async () => {
    const check = {
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "individual",
      payment: "loan",
      fairLowPaise: 18_20_000_00,
      fairHighPaise: 18_60_000_00,
    } as const;
    const second = createPool({ connectionString: url });
    try {
      await Promise.all([
        new PostgresPriceCheckRepository(database.pool).save("user_hist", check),
        new PostgresPriceCheckRepository(second).save("user_hist", {
          ...check,
          fairLowPaise: 18_00_000_00,
        }),
      ]);
    } finally {
      await second.end();
    }
    const repo = new PostgresPriceCheckRepository(database.pool);
    const history = await repo.list("user_hist", 50);
    expect(history).toHaveLength(1);
    expect(history[0]?.variantName).toMatch(/Thar/);
    expect(await repo.save("user_hist", { ...check, variantId: "no-such-car" })).toBeNull();
  });

  it("notifications: a new quote reaches buyers who priced the car nearby, once each", async () => {
    // user_hist priced the Thar at Kondapur (500084), ~2.7 km from Deccan Auto (Gachibowli);
    // user_far priced it ~70 km away (out of range); user_muted turned price alerts off.
    await database.pool.query(
      `INSERT INTO pincodes (pincode, rto_code, locality, latitude, longitude)
       VALUES ('500100', 'TG-07', 'Far away', 17.90000, 78.90000) ON CONFLICT DO NOTHING`,
    );
    await database.pool.query(
      `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise)
       VALUES ('user_far', 'thar-lx-4wd-at', '500100', 'individual', 'cash', 100, 200),
              ('user_muted', 'thar-lx-4wd-at', '500084', 'individual', 'cash', 100, 200)`,
    );
    const notifications = new PostgresNotificationRepository(database.pool);
    await notifications.savePreferences("user_muted", {
      priceDrops: false,
      enquiryUpdates: true,
      weeklyDigest: false,
      whatsappTips: false,
    });

    const { rows: quotes } = await database.pool.query<{ id: number }>(
      "SELECT max(id) AS id FROM showroom_offers WHERE showroom_id = 'deccan-auto'",
    );
    const event = {
      offerId: quotes[0]?.id ?? 0,
      showroomId: "deccan-auto",
      variantId: "thar-lx-4wd-at",
    };
    expect(await notifications.addNewQuote(event)).toBe(1); // user_hist only
    expect(await notifications.addNewQuote(event)).toBe(0); // replay: nothing new
    const { notifications: mine, unread } = await notifications.list("user_hist", 10);
    expect(unread).toBe(1);
    expect(mine[0]).toMatchObject({ kind: "new_quote", link: "/compare?car=thar-lx-4wd-at" });
    expect(mine[0]?.title).toContain("Thar");
    expect((await notifications.list("user_far", 10)).unread).toBe(0);

    expect(await notifications.markRead("user_far", null)).toBe(0); // can't touch others'
    expect(await notifications.markRead("user_hist", null)).toBe(1);
  });

  it("privacy: every user_id / created_by table is covered, and every user table soft-deletes", async () => {
    const tablesWith = async (column: string) =>
      (
        await database.pool.query<{ table_name: string }>(
          `SELECT DISTINCT table_name FROM information_schema.columns
            WHERE table_schema = current_schema() AND column_name = $1`,
          [column],
        )
      ).rows
        .map((r) => r.table_name)
        .sort();
    const userTables = await tablesWith("user_id");
    expect(userTables).toEqual(Object.keys(PERSONAL_DATA_TABLES).sort());
    expect(await tablesWith("created_by")).toEqual(Object.keys(AUTHORED_TABLES).sort());
    const softDeletable = await tablesWith("deleted_at");
    for (const table of userTables) expect(softDeletable).toContain(table);
  });

  it("privacy: an admin's entries are exported, and kept but unlinked on erasure", async () => {
    await database.pool.query(
      `UPDATE showroom_offers SET created_by = 'user_admin_x' WHERE id = (SELECT min(id) FROM showroom_offers)`,
    );
    const store = new PostgresPersonalDataStore(database.pool);
    expect((await store.export("user_admin_x")).showroom_offers_entered_by_you).toHaveLength(1);

    const before = await database.pool.query("SELECT count(*)::int AS n FROM showroom_offers");
    expect(await store.softDelete("user_admin_x")).toMatchObject({ showroom_offers_unlinked: 1 });
    const after = await database.pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM showroom_offers",
    );
    expect(after.rows[0]?.n).toBe((before.rows[0] as { n: number }).n);
    const left = await database.pool.query(
      "SELECT 1 FROM showroom_offers WHERE created_by = 'user_admin_x'",
    );
    expect(left.rowCount).toBe(0);
    const unlinked = await database.pool.query(
      "SELECT 1 FROM showroom_offers WHERE created_by = $1",
      [ERASED_AUTHOR],
    );
    expect(unlinked.rowCount).toBeGreaterThan(0);
  });

  it("privacy: closing an account soft-deletes one person's rows, all or nothing", async () => {
    const store = new PostgresPersonalDataStore(database.pool);
    const exported = await store.export("user_hist");
    expect(exported.price_checks).toHaveLength(1);
    expect(exported.notifications).toHaveLength(1);

    expect(await store.softDelete("user_hist")).toMatchObject({
      price_checks: 1,
      notifications: 1,
    });
    const after = await store.export("user_hist");
    expect(Object.values(after).every((rows) => rows.length === 0)).toBe(true);
    // Nothing removed: the rows are still there, marked deleted.
    const kept = await database.pool.query(
      "SELECT 1 FROM price_checks WHERE user_id = 'user_hist' AND deleted_at IS NOT NULL",
    );
    expect(kept.rowCount).toBe(1);
    expect((await store.export("user_far")).price_checks).toHaveLength(1);
    // Repeating changes nothing.
    expect(await store.softDelete("user_hist")).toMatchObject({
      price_checks: 0,
      notifications: 0,
    });
    // The account is marked closed, so access control refuses its remaining tokens.
    expect(await store.isClosed("user_hist")).toBe(true);
    expect(await store.isClosed("user_far")).toBe(false);
  });

  it("privacy: a closed account's enquiries keep the row but lose name, number and message", async () => {
    await database.pool.query(
      `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                              preferred_contact, message, consented_at)
       VALUES ('user_closing', 'closing-key-01', 'deccan-auto', 'thar-lx-4wd-at', 'Sai',
               '+919849012345', 'call', 'Call after 6', now())`,
    );
    await new PostgresPersonalDataStore(database.pool).softDelete("user_closing");
    const { rows } = await database.pool.query<{
      buyer_name: string | null;
      phone: string | null;
      message: string | null;
      deleted_at: Date | null;
    }>(
      "SELECT buyer_name, phone, message, deleted_at FROM enquiries WHERE user_id = 'user_closing'",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ buyer_name: null, phone: null, message: null });
    expect(rows[0]?.deleted_at).toBeInstanceOf(Date);
    const enquiries = new PostgresEnquiryRepository(database.pool);
    expect(await enquiries.listForUser("user_closing", 10)).toEqual([]);
    const inbox = await enquiries.listAll(
      { status: null, search: null, showroomId: null },
      null,
      500,
    );
    expect(inbox.some((e) => e.message === "Call after 6")).toBe(false);
  });

  describe("closing an account while its owner's requests are still arriving", () => {
    const check = {
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "individual",
      payment: "cash",
      fairLowPaise: 100,
      fairHighPaise: 200,
    } as const;
    const preferences = {
      priceDrops: true,
      enquiryUpdates: true,
      weeklyDigest: false,
      whatsappTips: false,
    };
    const enquiry = (userId: string) => ({
      userId,
      idempotencyKey: `race-key-${userId}`,
      showroomId: "deccan-auto",
      variantId: "thar-lx-4wd-at",
      offerId: null,
      buyerName: "Asha",
      phone: "+919849012345",
      preferredContact: "call" as const,
      message: null,
    });
    const liveRows = async (userId: string) => {
      const { rows } = await database.pool.query<{ n: number }>(
        `SELECT ((SELECT count(*) FROM price_checks WHERE user_id = $1 AND deleted_at IS NULL)
               + (SELECT count(*) FROM enquiries WHERE user_id = $1 AND deleted_at IS NULL)
               + (SELECT count(*) FROM notifications WHERE user_id = $1 AND deleted_at IS NULL)
               + (SELECT count(*) FROM notification_preferences
                   WHERE user_id = $1 AND deleted_at IS NULL))::int AS n`,
        [userId],
      );
      return rows[0]?.n;
    };
    const isWaiting = async (work: Promise<unknown>) =>
      (await Promise.race([
        work.then(
          () => "done",
          () => "done",
        ),
        new Promise((resolve) => setTimeout(resolve, 150, "waiting")),
      ])) === "waiting";

    it("a write that is first is swept up with the rest", async () => {
      const second = createPool({ connectionString: url });
      const writer = await second.connect();
      try {
        await writer.query("BEGIN");
        expect(await lockOpenAccounts(writer, ["user_race_a"])).toEqual(["user_race_a"]);
        await writer.query(
          `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment,
                                     fair_low_paise, fair_high_paise)
           VALUES ('user_race_a', 'thar-lx-4wd-at', '500084', 'individual', 'cash', 1, 2)`,
        );
        const closing = new PostgresPersonalDataStore(database.pool).softDelete("user_race_a");
        expect(await isWaiting(closing)).toBe(true);
        await writer.query("COMMIT");
        expect(await closing).toMatchObject({ price_checks: 1 });
        expect(await liveRows("user_race_a")).toBe(0);
      } finally {
        writer.release();
        await second.end();
      }
    });

    it("a write that is second waits, then saves nothing", async () => {
      const userId = "user_race_b";
      await new PostgresPriceCheckRepository(database.pool).save(userId, check);
      const second = createPool({ connectionString: url });
      const closer = await second.connect();
      try {
        await closer.query("BEGIN");
        await closer.query("UPDATE accounts SET deleted_at = now() WHERE user_id = $1", [userId]);
        await closer.query("UPDATE price_checks SET deleted_at = now() WHERE user_id = $1", [
          userId,
        ]);
        const notifications = new PostgresNotificationRepository(database.pool);
        const writes = [
          new PostgresPriceCheckRepository(database.pool).save(userId, check),
          new PostgresEnquiryRepository(database.pool).createOnce(enquiry(userId)),
          notifications.savePreferences(userId, preferences),
          notifications.addEnquiryUpdate(userId, {
            kind: "enquiry_update",
            title: "Passed on",
            body: "Your enquiry was passed on.",
            link: null,
            dedupeKey: "race",
          }),
        ];
        const settled = Promise.allSettled(writes);
        expect(await Promise.all(writes.map(isWaiting))).toEqual([true, true, true, true]);
        await closer.query("COMMIT");
        const results = await settled;
        for (const result of results.slice(0, 3)) {
          expect(result).toMatchObject({ status: "rejected", reason: { code: "account_closed" } });
        }
        expect(results[3]).toEqual({ status: "fulfilled", value: false });
        expect(await liveRows(userId)).toBe(0);
      } finally {
        closer.release();
        await second.end();
      }
    });
  });

  it("price history: clearing hides rows without removing them; checking again brings one back", async () => {
    const repo = new PostgresPriceCheckRepository(database.pool);
    const check = {
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "company",
      payment: "cash",
      fairLowPaise: 100,
      fairHighPaise: 200,
    } as const;
    await repo.save("user_clear", check);
    expect(await repo.clear("user_clear")).toBe(1);
    expect(await repo.list("user_clear", 10)).toEqual([]);
    const kept = await database.pool.query(
      "SELECT 1 FROM price_checks WHERE user_id = 'user_clear'",
    );
    expect(kept.rowCount).toBe(1);
    await repo.save("user_clear", { ...check, fairLowPaise: 150 });
    const back = await repo.list("user_clear", 10);
    expect(back.map((c) => c.fairLowPaise)).toEqual([150]);
  });
});
