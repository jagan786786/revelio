/** The shortlist and its alerts, from a published quote to the buyer's notification. */
import { beforeEach, describe, expect, it } from "vitest";
import {
  PostgresWishlistRepository,
  WishlistService,
} from "../../../../src/features/wishlist/index.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const CAR = "thar-lx-4wd-at";
type Item = { variantId: string; pincode: string; priceAlerts: boolean; lowestPaise: number };
type Told = { kind: string; title: string; body: string; link: string };

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const put = (over: object = {}, token = "user-token", variantId = CAR) =>
  api.call<Item & { code?: string }>(token, "PUT", `/v1/wishlist/${variantId}`, {
    ...{ pincode: "500084", ownerType: "individual", paymentMode: "cash", priceAlerts: true },
    ...over,
  });
const list = async (token = "user-token") =>
  (await api.call<{ data: Item[] }>(token, "GET", "/v1/wishlist")).body.data;
const settle = async () => {
  api.outbox.wake();
  await api.outbox.idle();
  api.outbox.wake(); // what the first round stored
  await api.outbox.idle();
};
const told = async (token = "user-token") =>
  (await api.call<{ data: Told[] }>(token, "GET", "/v1/notifications")).body.data;

/** A new complete quote of `showroomId`, `difference` paise above its fixed charges. */
const publish = async (showroomId: string, exShowroomPaise: number) => {
  const charges = {
    ex_showroom: exShowroomPaise,
    ...{ road_tax: 2_74_500_00, road_safety_cess: 5_000_00, registration: 600_00 },
    ...{ hsrp: 1_100_00, smart_card: 200_00, tcs: 15_250_00, insurance: 60_000_00 },
  };
  const saved = await api.call<{ id: number }>("admin-token", "POST", "/v1/admin/showroom-offers", {
    ...{ showroomId, variantId: CAR, effectiveFrom: inDays(0), collectedOn: inDays(0) },
    ...{ source: "dealer_quote", confirmUnusual: true },
    charges: Object.entries(charges).map(([code, amountPaise]) => ({ code, amountPaise })),
  });
  expect(saved.status, JSON.stringify(saved.body)).toBe(201);
  await api.approve(saved.body.id);
  await settle();
  return saved.body.id;
};
const repeatEvents = async () => {
  await api.pool.query("UPDATE outbox_events SET delivered_at = NULL, next_attempt_at = now()");
  await settle();
};

describe("the shortlist", () => {
  it("has a car once for a pincode, also when it is tapped twice at once", async () => {
    await Promise.all([put(), put(), put({ priceAlerts: false })]);
    await put({ pincode: "500081" });
    expect((await list()).map((item) => item.pincode).sort()).toEqual(["500081", "500084"]);
    expect(await list("other-token")).toEqual([]);
  });

  it("is off alerts unless asked, can be emptied twice, and comes back clean", async () => {
    expect((await put({ priceAlerts: undefined })).body.priceAlerts).toBe(false);
    const path = `/v1/wishlist/${CAR}?pincode=500084`;
    expect((await api.call("user-token", "DELETE", path)).status).toBe(204);
    expect((await api.call("user-token", "DELETE", path)).status).toBe(204);
    expect(await list()).toEqual([]);
    expect((await put({ priceAlerts: false })).status).toBe(200);
    expect(await list()).toHaveLength(1);
  });

  it("refuses a car or place we don't know", async () => {
    expect((await put({}, "user-token", "nothing")).body.code).toBe("unknown_car_or_pincode");
    expect((await put({ pincode: "999999" })).status).toBe(404);
  });
});

describe("alerts for a lower price", () => {
  it("tells of a lower one, once, with a link to that very quote", async () => {
    const lowest = (await put()).body.lowestPaise;
    const id = await publish("deccan-auto", 14_00_000_00);
    const expected = 14_00_000_00 + 3_56_650_00;
    expect(lowest).toBeGreaterThan(expected);
    await repeatEvents();
    const all = await told();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ kind: "lower_price" });
    expect(all[0]?.body).toContain("₹17,56,650");
    expect(all[0]?.link).toContain(`&offer=${String(id)}`);
    expect((await list())[0]?.lowestPaise).toBe(expected);
  });

  it("not of a higher one, nor of one that leaves charges out", async () => {
    await put();
    await publish("deccan-auto", 18_00_000_00);
    expect(await told()).toEqual([]);
    const { rows } = await api.pool.query<{ id: number }>(
      `INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, source, collected_on, created_by)
       SELECT id, $1, daterange($2::date, NULL), 'dealer_quote', $2, 'user_x' FROM showrooms
        WHERE id NOT IN (SELECT showroom_id FROM showroom_offers WHERE variant_id = $1) LIMIT 1
       RETURNING id`,
      [CAR, inDays(0)],
    );
    if (rows[0]) await api.approve(rows[0].id);
    await settle();
    expect(await told()).toEqual([]);
  });

  it("not with alerts off for the car, off in the settings, or for a car taken off", async () => {
    await put({ priceAlerts: false });
    await put({}, "other-token");
    const settings = { priceDrops: false, enquiryUpdates: true };
    await api.pool.query(
      `INSERT INTO notification_preferences (user_id, price_drops) VALUES ('user_other', $1)`,
      [settings.priceDrops],
    );
    await put({}, "support-token");
    await api.call("support-token", "DELETE", `/v1/wishlist/${CAR}?pincode=500084`);
    await publish("deccan-auto", 14_00_000_00);
    for (const token of ["user-token", "other-token", "support-token"]) {
      expect(await told(token)).toEqual([]);
    }
  });

  it("is one notification for a buyer who would also hear of it as a new quote", async () => {
    await put();
    await api.call("user-token", "PUT", "/v1/price-checks", {
      ...{ variantId: CAR, pincode: "500084", ownerType: "individual", payment: "cash" },
      ...{ fairLowPaise: 100, fairHighPaise: 200 },
    });
    await publish("deccan-auto", 14_00_000_00);
    await repeatEvents();
    expect((await told()).map((n) => n.kind)).toEqual(["lower_price"]);
  });
});

describe("two workers looking up the same car's lowest price", () => {
  const offer = (rupees: number) => ({
    ...{ offerId: rupees, payablePaise: rupees * 100, showroomName: "Any" },
  });
  type Offer = ReturnType<typeof offer>;
  const stored = async () => (await list())[0]?.lowestPaise;
  const alerts = async () =>
    (
      await api.pool.query<{ paise: number }>(
        `SELECT (payload->>'payablePaise')::float8 AS paise FROM outbox_events
          WHERE kind = 'wishlist.lower_price' ORDER BY created_at`,
      )
    ).rows.map((row) => row.paise);
  /** A worker whose first look answers only when told to; later looks see `now`. */
  const slowWorker = (old: Offer, now: Offer | null) => {
    let answer = () => {};
    let started = () => {};
    const looking = new Promise<void>((resolve) => (started = resolve));
    let looks = 0;
    const service = new WishlistService(new PostgresWishlistRepository(api.pool), {
      find: () => {
        looks += 1;
        if (looks > 1) return Promise.resolve(now);
        started();
        return new Promise(
          (resolve) =>
            (answer = () => {
              resolve(old);
            }),
        );
      },
    });
    return {
      service,
      looking,
      answer: () => {
        answer();
      },
    };
  };
  const event = { variantId: CAR, showroomId: "deccan-auto" };
  const worker = (found: Offer | null) =>
    new WishlistService(new PostgresWishlistRepository(api.pool), {
      find: () => Promise.resolve(found),
    });

  it.each([
    ["dearer", 15_00_000],
    ["the same as stored", 16_00_000],
  ])("the slow one doesn't put its old price back over a newer one (%s)", async (_, newer) => {
    await put();
    await worker(offer(16_00_000)).offerPublished(event); // where we start
    const before = await alerts();
    const slow = slowWorker(offer(14_00_000), offer(newer));
    const running = slow.service.offerPublished(event);
    await slow.looking; // has read the item, and is about to find ₹14 lakh…
    await worker(offer(newer)).offerPublished(event); // …which is gone when this one looks
    slow.answer();
    await running;
    expect(await stored()).toBe(newer * 100);
    expect((await alerts()).slice(before.length)).not.toContain(14_00_000_00);
  });

  it("nor over the news that there is none any more", async () => {
    await put();
    const slow = slowWorker(offer(14_00_000), null);
    const running = slow.service.offerPublished(event);
    await slow.looking;
    await worker(null).offerPublished(event); // withdrawn: nothing to find
    expect(await stored()).toBeNull();
    slow.answer();
    await running;
    expect(await stored()).toBeNull();
    expect(await alerts()).toEqual([]);
  });

  it("nor does the buyer's own save", async () => {
    const slow = slowWorker(offer(14_00_000), offer(15_00_000));
    const saving = slow.service.save("user_buyer", {
      ...{ variantId: CAR, pincode: "500084", ownerType: "individual", paymentMode: "cash" },
      priceAlerts: true,
    });
    await slow.looking;
    await worker(offer(15_00_000)).offerPublished(event);
    slow.answer();
    expect((await saving).lowestPaise).toBe(15_00_000_00);
  });
});

describe("a long shortlist", () => {
  it("is all there, a page at a time, and any car on it can be asked for", async () => {
    await api.pool.query(
      `INSERT INTO pincodes (pincode, locality, rto_code, latitude, longitude)
       SELECT (600000 + n)::text, 'Place ' || n, p.rto_code, p.latitude, p.longitude
         FROM pincodes p, generate_series(1, 110) n WHERE p.pincode = '500084'`,
    );
    await api.pool.query(
      `INSERT INTO wishlist_items (user_id, variant_id, pincode, owner_type, payment_mode)
       SELECT 'user_buyer', $1, (600000 + n)::text, 'individual', 'cash'
         FROM generate_series(1, 110) n`,
      [CAR],
    );
    const seen = new Set<string>();
    let after: string | null = null;
    do {
      const page: { body: { data: Item[]; nextAfter: string | null } } = await api.call(
        "user-token",
        "GET",
        `/v1/wishlist${after ? `?after=${after}` : ""}`,
      );
      page.body.data.forEach((item) => seen.add(item.pincode));
      after = page.body.nextAfter;
    } while (after);
    expect(seen.size).toBe(110);
    const one = (pincode: string, token = "user-token") =>
      api.call<{ data: Item | null }>(token, "GET", `/v1/wishlist/${CAR}?pincode=${pincode}`);
    expect((await one("600001")).body.data?.pincode).toBe("600001");
    expect((await one("500084")).body.data).toBeNull();
    expect((await one("600001", "other-token")).body.data).toBeNull();
  });
});

describe("an alert that waited", () => {
  /** A lower price is found and its alert stored, but not delivered yet. */
  const waiting = async () => {
    await put();
    const offerId = await publishQuietly(14_00_000_00);
    await new WishlistService(new PostgresWishlistRepository(api.pool), {
      find: () =>
        Promise.resolve({ offerId, payablePaise: 17_56_650_00, showroomName: "Deccan Auto" }),
    }).offerPublished({ variantId: CAR, showroomId: "deccan-auto" });
    const { rowCount } = await api.pool.query(
      "SELECT 1 FROM outbox_events WHERE kind = 'wishlist.lower_price' AND delivered_at IS NULL",
    );
    expect(rowCount).toBe(1);
    return offerId;
  };
  /** Visible, without the events that publishing it sends. */
  const publishQuietly = async (exShowroomPaise: number) => {
    await put({ priceAlerts: false });
    const id = await publish("deccan-auto", exShowroomPaise);
    await put();
    await api.pool.query("UPDATE wishlist_items SET lowest_paise = 9999999900");
    return id;
  };

  it("is delivered if nothing changed", async () => {
    await waiting();
    await settle();
    expect((await told()).map((one) => one.kind)).toEqual(["lower_price"]);
  });

  it.each([
    ["alerts were turned off for the car", () => put({ priceAlerts: false })],
    [
      "the car was taken off",
      () => api.call("user-token", "DELETE", `/v1/wishlist/${CAR}?pincode=500084`),
    ],
    ["the purchase was changed", () => put({ paymentMode: "loan" })],
    [
      "the quote was withdrawn",
      (offerId: number) =>
        api.pool.query(
          "UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'typo' WHERE id = $1",
          [offerId],
        ),
    ],
  ])("is dropped if %s", async (_, change) => {
    await change(await waiting());
    await settle();
    expect(await told()).toEqual([]);
  });
});

describe("saving a car while its price can't be looked up", () => {
  const purchase = {
    ...{ variantId: CAR, pincode: "500084", ownerType: "individual" as const },
    ...{ paymentMode: "cash" as const, priceAlerts: true },
  };
  const broken = () =>
    new WishlistService(new PostgresWishlistRepository(api.pool), {
      find: () => Promise.reject(new Error("no connection")),
    });

  it("says it is saved, and finds the price later", async () => {
    expect(await broken().save("user_buyer", purchase)).toMatchObject({
      ...{ variantId: CAR, priceAlerts: true, lowestPaise: null },
    });
    expect((await list())[0]?.lowestPaise).toBeNull();
    await settle();
    expect((await list())[0]?.lowestPaise).toBeGreaterThan(0);
    expect(await told()).toEqual([]); // where alerts start from isn't news
  });

  it("keeps the price we have when the same is sent again, or alerts go off", async () => {
    const before = (await put()).body.lowestPaise;
    expect(before).toBeGreaterThan(0);
    expect((await broken().save("user_buyer", purchase)).lowestPaise).toBe(before);
    const off = await broken().save("user_buyer", { ...purchase, priceAlerts: false });
    expect(off).toMatchObject({ priceAlerts: false, lowestPaise: before });
  });
});

it("a car that moves to the top doesn't bring the pages after it back", async () => {
  await api.pool.query(
    `INSERT INTO pincodes (pincode, locality, rto_code)
     SELECT (600000 + n)::text, 'Place ' || n, p.rto_code
       FROM pincodes p, generate_series(1, 60) n WHERE p.pincode = '500084'`,
  );
  await api.pool.query(
    `INSERT INTO wishlist_items (user_id, variant_id, pincode, owner_type, payment_mode, created_at)
     SELECT 'user_buyer', $1, (600000 + n)::text, 'individual', 'cash',
            now() - n * interval '1 microsecond' - interval '1 day'
       FROM generate_series(1, 60) n`,
    [CAR],
  );
  type Page = { data: (Item & { id: string })[]; nextAfter: string | null };
  const page = async (after: string | null) =>
    (
      await api.call<Page>(
        "user-token",
        "GET",
        `/v1/wishlist${after ? `?after=${encodeURIComponent(after)}` : ""}`,
      )
    ).body;
  const first = await page(null);
  const last = first.data.at(-1);
  if (!last) throw new Error("no page");
  await api.call("user-token", "DELETE", `/v1/wishlist/${last.variantId}?pincode=${last.pincode}`);
  await put({ pincode: last.pincode }, "user-token", last.variantId);
  const second = await page(first.nextAfter);
  const seen = new Set(first.data.map((item) => item.id));
  expect(second.data).toHaveLength(25);
  expect(second.data.filter((item) => seen.has(item.id))).toEqual([]);
  const third = await page(second.nextAfter);
  expect(third.data).toHaveLength(10);
  expect(third.nextAfter).toBeNull();
  for (const wrong of ["nonsense", `2026-13-45T00:00:00.000000Z_${last.id}`]) {
    expect((await api.call("user-token", "GET", `/v1/wishlist?after=${wrong}`)).status).toBe(400);
  }
});
