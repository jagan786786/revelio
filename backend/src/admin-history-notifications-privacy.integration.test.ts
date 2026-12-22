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
import { PostgresEnquiryRepository } from "./features/enquiries/repositories/enquiry.pg-repository.js";
import { PostgresNotificationRepository } from "./features/notifications/repositories/notification.pg-repository.js";
import { PostgresPriceCheckRepository } from "./features/price-checks/repositories/price-check.pg-repository.js";
import { createPool } from "./shared/database/pool.js";
import { createTestDatabase, type TestDatabase } from "./shared/testing/database.js";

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
        new PostgresCatalogueRepository(database.pool).createShowroom(showroom),
        new PostgresCatalogueRepository(second).createShowroom(showroom),
      ]);
      const outcomes = [a, b].map((r) => (r.ok ? "created" : r.reason)).sort();
      expect(outcomes).toEqual(["created", "exists"]);
      const created = [a, b].find((r) => r.ok);
      expect(created?.ok && created.showroom.latitude).toBeCloseTo(17.4968);
    } finally {
      await second.end();
    }
    const catalogue = new PostgresCatalogueRepository(database.pool);
    expect(await catalogue.replaceShowroom({ ...showroom, isActive: false })).toMatchObject({
      ok: true,
    });
    expect(await catalogue.createShowroom({ ...showroom, id: "x-1", pincode: "999999" })).toEqual({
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
    expect(await catalogue.createVariant(car)).toBe(true);
    expect(await catalogue.createVariant({ ...car, id: "roxx-mx1-again" })).toBe(false);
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
        new PostgresEnquiryRepository(database.pool).changeStatus(id, "sent", ["new"]),
        new PostgresEnquiryRepository(second).changeStatus(id, "sent", ["new"]),
      ]);
      expect(results.map((r) => r.outcome).sort()).toEqual(["changed", "not_allowed"]);
    } finally {
      await second.end();
    }
    const inbox = await new PostgresEnquiryRepository(database.pool).listAll("sent", 10);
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

    const event = { offerId: 987, showroomId: "deccan-auto", variantId: "thar-lx-4wd-at" };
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

  it("privacy: every table with a user_id or created_by is covered by export and erasure", async () => {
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
    expect(await tablesWith("user_id")).toEqual(Object.keys(PERSONAL_DATA_TABLES).sort());
    expect(await tablesWith("created_by")).toEqual(Object.keys(AUTHORED_TABLES).sort());
  });

  it("privacy: an admin's entries are exported, and kept but unlinked on erasure", async () => {
    await database.pool.query(
      `UPDATE showroom_offers SET created_by = 'user_admin_x' WHERE id = (SELECT min(id) FROM showroom_offers)`,
    );
    const store = new PostgresPersonalDataStore(database.pool);
    expect((await store.export("user_admin_x")).showroom_offers_entered_by_you).toHaveLength(1);

    const before = await database.pool.query("SELECT count(*)::int AS n FROM showroom_offers");
    expect(await store.erase("user_admin_x")).toMatchObject({ showroom_offers_unlinked: 1 });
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

  it("privacy: exports and erases one person's data, all or nothing, leaving others'", async () => {
    const store = new PostgresPersonalDataStore(database.pool);
    const exported = await store.export("user_hist");
    expect(exported.price_checks).toHaveLength(1);
    expect(exported.notifications).toHaveLength(1);

    const deleted = await store.erase("user_hist");
    expect(deleted).toMatchObject({ price_checks: 1, notifications: 1 });
    const after = await store.export("user_hist");
    expect(Object.values(after).every((rows) => rows.length === 0)).toBe(true);
    expect((await store.export("user_far")).price_checks).toHaveLength(1);
  });
});
