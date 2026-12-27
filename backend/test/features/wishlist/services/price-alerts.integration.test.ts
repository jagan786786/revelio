/** The shortlist and its alerts, from a published quote to the buyer's notification. */
import { beforeEach, describe, expect, it } from "vitest";
import {
  PostgresWishlistRepository,
  WishlistService,
  type OfferSource,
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
const publish = async (showroomId: string, exShowroomPaise: number, approved = true) => {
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
  if (approved) await api.approve(saved.body.id);
  await settle();
  return saved.body.id;
};
const serviceThat = (find: OfferSource["find"]) =>
  new WishlistService(new PostgresWishlistRepository(api.pool), { find });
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
  /** An offer that costs so many rupees; its id tells them apart. */
  const offer = (rupees: number) => ({ offerId: rupees, payablePaise: rupees * 100 });
  type Offers = ReturnType<typeof offer>[];
  const other = offer(17_00_000);
  const stored = async () => (await list())[0]?.lowestPaise;
  const alerts = async () =>
    (
      await api.pool.query<{ paise: number }>(
        `SELECT (payload->>'payablePaise')::float8 AS paise FROM outbox_events
          WHERE kind = 'wishlist.lower_price' ORDER BY created_at`,
      )
    ).rows.map((row) => row.paise);
  /** A worker whose first look answers only when told to; later looks see `now`. */
  const slowWorker = (old: Offers, now: Offers) => {
    let answer = () => {};
    let started = () => {};
    const looking = new Promise<void>((resolve) => (started = resolve));
    let looks = 0;
    const service = serviceThat(() => {
      looks += 1;
      if (looks > 1) return Promise.resolve(now);
      started();
      return new Promise((resolve) => {
        answer = () => {
          resolve(old);
        };
      });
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
  const worker = (...found: Offers) => serviceThat(() => Promise.resolve(found));

  it.each([
    ["dearer", 15_00_000],
    ["the same as stored", 16_00_000],
  ])("the slow one doesn't put its old price back over a newer one (%s)", async (_, newer) => {
    await put();
    await worker(offer(16_00_000), other).offersChanged(event); // where we start
    const before = await alerts();
    const slow = slowWorker([offer(14_00_000), other], [offer(newer), other]);
    const running = slow.service.offersChanged(event);
    await slow.looking; // has read the item, and is about to find ₹14 lakh…
    await worker(offer(newer), other).offersChanged(event); // …which is gone when this one looks
    slow.answer();
    await running;
    expect(await stored()).toBe(newer * 100);
    expect((await alerts()).slice(before.length)).not.toContain(14_00_000_00);
  });

  it("nor over the news that there is none any more", async () => {
    await put();
    const slow = slowWorker([offer(14_00_000)], []);
    const running = slow.service.offersChanged(event);
    await slow.looking;
    // Withdrawn: nothing to find. (The demo's own offer, stored first, wasn't replaced.)
    await worker().offersChanged(event);
    expect(await stored()).toBeNull();
    slow.answer();
    await running;
    expect(await stored()).toBeNull();
    expect(await alerts()).toEqual([]);
  });

  it("nor does the buyer's own save", async () => {
    const slow = slowWorker([offer(14_00_000)], [offer(15_00_000)]);
    const saving = slow.service.save("user_buyer", {
      ...{ variantId: CAR, pincode: "500084", ownerType: "individual", paymentMode: "cash" },
      priceAlerts: true,
    });
    await slow.looking;
    await worker(offer(15_00_000)).offersChanged(event);
    slow.answer();
    expect((await saving).lowestPaise).toBe(15_00_000_00);
  });
});

describe("offers that go", () => {
  const withdraw = (id: number) =>
    api.call("admin-token", "POST", `/v1/admin/showroom-offers/${String(id)}/withdraw`, {
      reason: "not theirs",
    });
  const lowest = async () => (await list())[0]?.lowestPaise;
  const rest = 3_56_650_00; // what publish() adds to the ex-showroom price

  it("a withdrawn one is no longer the price to beat", async () => {
    await api.pool.query(
      "UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'x x'",
    );
    await publish("metro-motors", 16_00_000_00);
    const a = await publish("sri-venkateshwara", 14_00_000_00);
    expect((await put()).body.lowestPaise).toBe(14_00_000_00 + rest);
    expect((await withdraw(a)).status).toBeLessThan(300);
    await settle();
    expect(await lowest()).toBe(16_00_000_00 + rest);
    expect(await told()).toEqual([]);
    const c = await publish("deccan-auto", 15_00_000_00);
    const [alert, ...others] = await told();
    expect(others).toEqual([]);
    expect(alert?.link).toContain(`&offer=${String(c)}`);
    expect(alert?.body).toContain("₹1,00,000 less");
  });

  it("nor when its event comes after the new quote's", async () => {
    await api.pool.query(
      "UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'x x'",
    );
    await publish("metro-motors", 16_00_000_00);
    const a = await publish("sri-venkateshwara", 14_00_000_00);
    await put();
    await withdraw(a);
    await api.pool.query(
      "UPDATE outbox_events SET next_attempt_at = now() + interval '1 day' WHERE delivered_at IS NULL",
    );
    await publish("deccan-auto", 15_00_000_00);
    expect(await told()).toHaveLength(1);
    await repeatEvents();
    expect(await told()).toHaveLength(1);
    expect(await lowest()).toBe(15_00_000_00 + rest);
  });

  it("a showroom that closes takes its price along, and one that ends is noticed the next day", async () => {
    await api.pool.query(
      "UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'x x'",
    );
    await publish("metro-motors", 16_00_000_00);
    await publish("sri-venkateshwara", 15_00_000_00);
    const ends = await publish("deccan-auto", 14_00_000_00);
    await put();
    expect(await api.lookAtUncheckedPrices()).toBe(0);
    await api.pool.query(
      `UPDATE showroom_offers SET valid_during = daterange($2::date, $3::date) WHERE id = $1`,
      [ends, inDays(-3), inDays(0)],
    );
    await api.pool.query("UPDATE wishlist_items SET checked_at = now() - interval '1 day'");
    expect(await api.lookAtUncheckedPrices()).toBe(1);
    expect(await lowest()).toBe(15_00_000_00 + rest);

    const { body } = await api.call<{ data: Record<string, unknown>[] }>(
      "admin-token",
      "GET",
      "/v1/admin/showrooms",
    );
    const showroom = body.data.find((one) => one.id === "sri-venkateshwara");
    const { version, ...known } = showroom ?? {};
    const fields = Object.fromEntries(
      Object.entries(known).filter(
        ([key]) => !["id", "emailConfirmed", "whatsappConfirmed"].includes(key),
      ),
    );
    const closed = await api.call("admin-token", "PUT", "/v1/admin/showrooms/sri-venkateshwara", {
      ...fields,
      ...{ isActive: false, version },
    });
    expect(closed.status, JSON.stringify(closed.body)).toBeLessThan(300);
    await settle();
    expect(await lowest()).toBe(16_00_000_00 + rest);
    expect(await told()).toEqual([]);
  });

  it("while a showroom's next quote waits for approval, its last price is the one to beat", async () => {
    await api.pool.query(
      "UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'x x'",
    );
    const old = await publish("deccan-auto", 16_00_000_00);
    await api.pool.query(
      "UPDATE showroom_offers SET valid_during = daterange($2::date, NULL) WHERE id = $1",
      [old, inDays(-3)],
    );
    await put();
    const next = await publish("deccan-auto", 15_00_000_00, false);
    await api.pool.query("UPDATE wishlist_items SET checked_at = NULL");
    expect(await api.lookAtUncheckedPrices()).toBe(1);
    expect(await lowest()).toBeNull(); // nobody can have it today…
    await api.approve(next); // …but this one is compared with it
    await settle();
    expect(await told()).toHaveLength(1);
    expect(await lowest()).toBe(15_00_000_00 + rest);
  });
});

describe("a showroom that moves away", () => {
  const event = { showroomId: "deccan-auto" };
  const move = async () => {
    // To Warangal. As an admin's save does it: the place, and the event.
    await api.pool.query(
      "UPDATE showrooms SET latitude = 17.97, longitude = 79.59 WHERE id = 'deccan-auto'",
    );
    await api.pool.query(
      "INSERT INTO outbox_events (kind, payload) VALUES ('showroom.offers_changed', $1)",
      [event],
    );
  };

  it("takes its price along for the buyers it leaves behind", async () => {
    await publish("deccan-auto", 14_00_000_00);
    const before = (await put()).body.lowestPaise;
    await move();
    await settle();
    expect((await list())[0]?.lowestPaise).toBeGreaterThan(before);
  });

  it("isn't recommended to them by an alert that waited", async () => {
    await put();
    await publish("deccan-auto", 14_00_000_00);
    await api.pool.query("UPDATE notifications SET dedupe_key = 'old:' || id");
    const before = (await told()).length;
    expect(before).toBe(1);
    await api.pool.query(
      "UPDATE showrooms SET latitude = 17.97, longitude = 79.59 WHERE id = 'deccan-auto'",
    );
    // The same alert again, before anybody has looked at the price again.
    await api.pool.query(
      `UPDATE outbox_events SET delivered_at = NULL, next_attempt_at = now()
        WHERE kind = 'wishlist.lower_price'`,
    );
    await settle();
    expect(await told()).toHaveLength(before);
  });
});

describe("a popular car", () => {
  const watchers = (n: number) =>
    api.pool.query(
      `INSERT INTO wishlist_items (user_id, variant_id, pincode, owner_type, payment_mode, price_alerts)
       SELECT 'user_' || n, $1, '500084', 'individual', 'cash', true FROM generate_series(1, $2) n`,
      [CAR, n],
    );
  const event = { variantId: CAR, showroomId: "deccan-auto" };
  const checked = async () =>
    (await api.pool.query("SELECT 1 FROM wishlist_items WHERE checked_at IS NOT NULL")).rowCount;

  it("is looked at a page of buyers at a time, a few at once, with one comparison a page", async () => {
    await watchers(25);
    let looks = 0;
    const service = new WishlistService(
      new PostgresWishlistRepository(api.pool),
      {
        find: () => {
          looks += 1;
          return Promise.resolve([{ offerId: 1, payablePaise: 100 }]);
        },
      },
      undefined,
      undefined,
      10,
    );
    await service.offersChanged(event);
    expect(await checked()).toBe(10);
    expect(looks).toBe(1);
    await settle(); // the rest, as stored
    expect(await checked()).toBe(25);
  });

  it("one buyer's failure doesn't hold up the others, and is tried again by itself", async () => {
    await watchers(5);
    await api.pool.query("UPDATE wishlist_items SET pincode = '500081' WHERE user_id = 'user_3'");
    const service = new WishlistService(new PostgresWishlistRepository(api.pool), {
      find: ({ pincode }) =>
        pincode === "500081" ? Promise.reject(new Error("no")) : Promise.resolve([]),
    });
    await service.offersChanged(event);
    expect(await checked()).toBe(4);
    await settle();
    expect(await checked()).toBe(5);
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
    const id = await publish("deccan-auto", 14_00_000_00, false);
    await settle();
    await api.approve(id);
    // Deliver the approval's own event only: what it stores stays.
    // (The market figures have an event of their own.)
    const { rows } = await api.pool.query<{ payload: { showroomId: string; variantId: string } }>(
      `WITH all_of_them AS (
         UPDATE outbox_events SET delivered_at = now() WHERE delivered_at IS NULL
         RETURNING kind, payload)
       SELECT payload FROM all_of_them WHERE kind <> 'market.source_changed'`,
    );
    expect(rows).toHaveLength(1);
    const service = serviceThat(() =>
      Promise.resolve([
        { offerId: id, payablePaise: 17_56_650_00 },
        { offerId: seen, payablePaise: 18_50_000_00 },
      ]),
    );
    const seen = await lowestOffer();
    await service.offersChanged({ showroomId: "deccan-auto", variantId: CAR });
    const { rowCount } = await api.pool.query(
      "SELECT 1 FROM outbox_events WHERE kind = 'wishlist.lower_price' AND delivered_at IS NULL",
    );
    expect(rowCount).toBe(1);
    return id;
  };
  const lowestOffer = async () =>
    (
      await api.pool.query<{ id: number }>(
        "SELECT (known_offers->0->>'offerId')::float8 AS id FROM wishlist_items",
      )
    ).rows[0]?.id ?? 0;

  it("is delivered if nothing changed", async () => {
    await waiting();
    await settle();
    expect((await told()).map((one) => one.kind)).toEqual(["lower_price"]);
  });

  it.each([
    ["alerts were turned off for the car", () => put({ priceAlerts: false })],
    [
      "alerts were turned off and on again",
      async () => {
        await put({ priceAlerts: false });
        await put();
      },
    ],
    [
      "all price alerts were turned off and on again",
      async () => {
        const settings = { enquiryUpdates: true, weeklyDigest: false, whatsappTips: false };
        const path = "/v1/me/notification-preferences";
        for (const priceDrops of [false, true]) {
          const saved = await api.call("user-token", "PUT", path, { ...settings, priceDrops });
          expect(saved.status).toBeLessThan(300);
        }
      },
    ],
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
  const broken = () => serviceThat(() => Promise.reject(new Error("no connection")));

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
  const time = "2026-12-25T10:00:00.000000Z";
  for (const wrong of [
    "nonsense",
    ...[
      "2026-13-45T00:00:00.000000Z",
      "2026-02-30T00:00:00.000000Z",
      "0000-01-01T00:00:00.000000Z",
    ].map((at) => `${at}_${last.id}`),
    ...["-".repeat(36), "a".repeat(36), "", `${last.id}_1`].map((id) => `${time}_${id}`),
  ]) {
    expect((await api.call("user-token", "GET", `/v1/wishlist?after=${wrong}`)).status).toBe(400);
  }
});
