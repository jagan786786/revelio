import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresNotificationRepository } from "../../../../src/features/notifications/repositories/notification.pg-repository.js";
import { PostgresShowroomRepository } from "../../../../src/features/showrooms/index.js";
import { todayInIndia } from "../../../../src/shared/utils/time.js";
import { createTestDatabase, type TestDatabase } from "../../../../src/shared/testing/database.js";

describe("notifications persistence", () => {
  let database: TestDatabase;

  beforeAll(async () => {
    database = await createTestDatabase();
  });
  afterAll(async () => {
    await database.drop();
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
       VALUES ('user_hist','thar-lx-4wd-at','500084','individual','cash',100,200), ('user_far', 'thar-lx-4wd-at', '500100', 'individual', 'cash', 100, 200),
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
    expect(mine[0]).toMatchObject({
      kind: "new_quote",
      link:
        "/compare?car=thar-lx-4wd-at&pincode=500084&buyer=individual&payment=cash&radius=20" +
        `&offer=${String(event.offerId)}`,
    });
    expect(mine[0]?.title).toContain("Thar");
    expect((await notifications.list("user_far", 10)).unread).toBe(0);

    expect(await notifications.markRead("user_far", null)).toBe(0); // can't touch others'
    expect(await notifications.markRead("user_hist", null)).toBe(1);
  });

  it("alerts a buyer only as far away as the Showrooms page looks", async () => {
    // Due north of Deccan Auto (17.44010, 78.34890): 1 degree of latitude is 111.19 km.
    const north = (km: number) => 17.4401 + km / 111.19;
    await database.pool.query(
      `INSERT INTO pincodes (pincode, rto_code, locality, latitude, longitude)
       VALUES ('500201', 'TG-07', '19 km away', $1, 78.3489), ('500202', 'TG-07', '23 km away', $2, 78.3489)`,
      [north(19), north(23)],
    );
    await database.pool.query(
      `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise, checked_at)
       VALUES ('user_19', 'thar-lx-4wd-at', '500201', 'company', 'loan', 100, 200, now()),
              ('user_19', 'thar-lx-4wd-at', '500084', 'individual', 'cash', 100, 200, now() - interval '9 days'),
              ('user_23', 'thar-lx-4wd-at', '500202', 'individual', 'cash', 100, 200, now())`,
    );
    const { rows } = await database.pool.query<{ id: number }>(
      `SELECT max(id) AS id FROM showroom_offers WHERE showroom_id = 'deccan-auto'`,
    );
    const offerId = rows[0]?.id ?? 0;
    const notifications = new PostgresNotificationRepository(database.pool);
    const event = { offerId, showroomId: "deccan-auto", variantId: "thar-lx-4wd-at" };
    await notifications.addNewQuote(event);
    expect((await notifications.list("user_23", 10)).unread).toBe(0);
    const { notifications: mine } = await notifications.list("user_19", 10);
    const link = new URL(mine[0]?.link ?? "", "https://app.example");
    // Their latest check here, whole, so the page answers for the same purchase…
    expect(Object.fromEntries(link.searchParams)).toEqual({
      car: "thar-lx-4wd-at",
      pincode: "500201",
      buyer: "company",
      payment: "loan",
      radius: "20",
      offer: String(offerId),
    });
    // …and the page, asked exactly that, lists the quote.
    const origin = { latitude: north(19), longitude: 78.3489 };
    const page = await new PostgresShowroomRepository(database.pool, 45).findOffersNear({
      variantId: "thar-lx-4wd-at",
      origin: { ...origin, stateCode: "TG" },
      radiusKm: Number(link.searchParams.get("radius")),
      asOf: todayInIndia(new Date()),
      ranking: "price",
      required: [],
      limit: 50,
      ownerType: "company",
      quotesFor: ["individual"],
      differences: [],
    });
    expect(page.offers.map((entry) => entry.offer.id)).toContain(offerId);
  });
});
