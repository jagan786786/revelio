import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresNotificationRepository } from "../../../../src/features/notifications/repositories/notification.pg-repository.js";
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
    expect(mine[0]).toMatchObject({ kind: "new_quote", link: "/compare?car=thar-lx-4wd-at" });
    expect(mine[0]?.title).toContain("Thar");
    expect((await notifications.list("user_far", 10)).unread).toBe(0);

    expect(await notifications.markRead("user_far", null)).toBe(0); // can't touch others'
    expect(await notifications.markRead("user_hist", null)).toBe(1);
  });
});
