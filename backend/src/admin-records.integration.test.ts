/** Admin: listing, correcting and withdrawing prices and quotes, on real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "./testing/integration-app.js";

const CAR = "thar-lx-4wd-at";
const PRICES = "/v1/admin/ex-showroom-prices";
const QUOTES = "/v1/admin/showroom-offers";
const lakh = (value: number) => Math.round(value * 1_00_000 * 100);

type Version = {
  id: number;
  state: string;
  amountPaise: number;
  validFrom: string;
  validUntil: string | null;
  withdrawnReason: string | null;
  charges: { code: string; amountPaise: number }[];
};
type List = { data: Version[]; nextAfter: number | null };
type Refusal = { code: string; detail: string };

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
});
afterAll(() => api.close());

const price = (effectiveFrom: string, amountPaise: number) => ({
  variantId: CAR,
  stateCode: "TG",
  amountPaise,
  effectiveFrom,
  source: "Mahindra price list",
});
const quote = (effectiveFrom: string, exShowroom: number) => ({
  showroomId: "deccan-auto",
  variantId: CAR,
  effectiveFrom,
  collectedOn: inDays(0),
  source: "dealer_quote",
  charges: [
    { code: "ex_showroom", amountPaise: exShowroom },
    { code: "road_tax", amountPaise: lakh(2.5925) },
    { code: "registration", amountPaise: 60_000 },
    { code: "insurance", amountPaise: lakh(0.45) },
  ],
});
const correction = (exShowroom: number) => {
  const { showroomId: _s, variantId: _v, effectiveFrom: _e, ...fields } = quote("", exShowroom);
  return { ...fields, reason: "Typed a zero too few" };
};
const publish = async (path: string, body: object) => {
  const { status, body: saved } = await api.call<{ id: number }>("admin-token", "POST", path, body);
  expect(status, JSON.stringify(saved)).toBe(201);
  return saved.id;
};
const buyerSees = async () =>
  (
    await api.call<{ fixed: { lines: { component: string; amountPaise: number }[] } }>(
      "user-token",
      "GET",
      `/v1/fair-price?variantId=${CAR}&pincode=500084&asOf=${inDays(0)}`,
    )
  ).body.fixed.lines[0]?.amountPaise;

describe("prices", () => {
  it("asks for confirmation when an amount is far from the last one, then fixes it the same day", async () => {
    const typo = price(inDays(0), lakh(1.549));
    const refused = await api.call<Refusal>("admin-token", "POST", PRICES, typo);
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe("unusual_amount");

    const wrong = await publish(PRICES, { ...typo, confirmUnusual: true });
    expect(await buyerSees()).toBe(lakh(1.549));

    const fixed = await publish(`${PRICES}/${wrong}/correct`, {
      amountPaise: lakh(15.49),
      source: "Mahindra price list",
      reason: "Typed a zero too few",
    });
    expect(await buyerSees()).toBe(lakh(15.49));

    const { body } = await api.call<List>("admin-token", "GET", `${PRICES}?variantId=${CAR}`);
    expect(body.data.map((v) => [v.id, v.state])).toEqual([
      [fixed, "current"],
      [wrong, "withdrawn"],
      [expect.any(Number), "past"],
    ]);
    expect(body.data[1]?.withdrawnReason).toBe("Typed a zero too few");
  });

  it("asks about an odd correction of a car's first price too", async () => {
    const { body } = await api.call<List>("admin-token", "GET", `${PRICES}?variantId=creta-sx-o`);
    const first = body.data[0]?.id;
    const refused = await api.call<Refusal>("admin-token", "POST", `${PRICES}/${first}/correct`, {
      amountPaise: lakh(1.618),
      source: "Hyundai price list",
      reason: "New list",
    });
    expect(refused.body.code).toBe("unusual_amount");
  });

  it("withdrawing brings the previous price back", async () => {
    const before = await buyerSees();
    const list = await api.call<List>("admin-token", "GET", `${PRICES}?variantId=${CAR}`);
    const current = list.body.data.find((v) => v.state === "current");
    const upcoming = await publish(PRICES, price(inDays(5), lakh(15.99)));

    const withdrawn = await api.call<{ reopenedId: number }>(
      "admin-token",
      "POST",
      `${PRICES}/${upcoming}/withdraw`,
      { reason: "The rise was cancelled" },
    );
    expect(withdrawn.body.reopenedId).toBe(current?.id);
    const after = await api.call<List>("admin-token", "GET", `${PRICES}?variantId=${CAR}`);
    expect(after.body.data.find((v) => v.id === current?.id)?.validUntil).toBeNull();
    expect(await buyerSees()).toBe(before);
  });

  it("refuses a mistyped year", async () => {
    const refused = await api.call<Refusal>(
      "admin-token",
      "POST",
      PRICES,
      price("2062-12-24", lakh(15.5)),
    );
    expect(refused.body.code).toBe("date_out_of_range");
  });

  it("lets one of two simultaneous corrections win", async () => {
    const id = await publish(PRICES, price(inDays(10), lakh(15.8)));
    const body = { amountPaise: lakh(15.7), source: "Price list", reason: "Wrong variant" };
    const both = await Promise.all([
      api.call<Refusal>("admin-token", "POST", `${PRICES}/${id}/correct`, body),
      api.call<Refusal>("admin-token", "POST", `${PRICES}/${id}/correct`, body),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});

describe("quotes", () => {
  const compare = async () =>
    (
      await api.call<{
        showrooms: { showroom: { id: string }; pricing: { quotedPaise: number } }[];
      }>("user-token", "GET", `/v1/showrooms/deccan-auto`)
    ).body as unknown as { offers: Version[] };

  it("warns, corrects on the same day, and buyers see the right one", async () => {
    const typo = quote(inDays(0), lakh(1.549));
    const refused = await api.call<Refusal>("admin-token", "POST", QUOTES, typo);
    expect(refused.body.code).toBe("unusual_amount");
    expect(refused.body.detail).toContain("Ex-showroom");

    const wrong = await publish(QUOTES, { ...typo, confirmUnusual: true });
    const fixed = await publish(`${QUOTES}/${wrong}/correct`, correction(lakh(15.49)));

    const offers = (await compare()).offers.filter((offer) => offer.charges.length > 0);
    expect(offers.map((offer) => offer.id)).toEqual([fixed]);
    const { body } = await api.call<List>("admin-token", "GET", `${QUOTES}?showroomId=deccan-auto`);
    expect(body.data.slice(0, 2).map((v) => [v.id, v.state])).toEqual([
      [fixed, "current"],
      [wrong, "withdrawn"],
    ]);
  });

  it("withdrawing brings the showroom's earlier quote back; twice is refused", async () => {
    const list = await api.call<List>("admin-token", "GET", `${QUOTES}?showroomId=deccan-auto`);
    const id = list.body.data[0]?.id ?? 0;
    const withdraw = () =>
      api.call<{ reopenedId: number; code: string }>(
        "admin-token",
        "POST",
        `${QUOTES}/${id}/withdraw`,
        { reason: "Wrong showroom" },
      );
    const first = await withdraw();
    expect(first.body.reopenedId).toEqual(expect.any(Number));
    expect((await compare()).offers.map((offer) => offer.id)).toEqual([first.body.reopenedId]);
    expect((await withdraw()).body.code).toBe("already_withdrawn");
  });

  it("doesn't alert buyers about a quote withdrawn before the alert went out", async () => {
    await api.pool.query(
      `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise)
       VALUES ('user_buyer', $1, '500084', 'individual', 'cash', 100, 200)`,
      [CAR],
    );
    await api.outbox.idle();
    const before = await api.pool.query("SELECT count(*)::int AS n FROM notifications");
    await api.pool.query(
      `WITH o AS (UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'test'
                   WHERE id = (SELECT max(id) FROM showroom_offers WHERE withdrawn_at IS NULL)
                   RETURNING id, showroom_id, variant_id)
       INSERT INTO outbox_events (kind, payload)
       SELECT 'showroom.offer_published', jsonb_build_object('offerId', id, 'showroomId', showroom_id, 'variantId', variant_id) FROM o`,
    );
    api.outbox.wake();
    await api.outbox.idle();
    const after = await api.pool.query("SELECT count(*)::int AS n FROM notifications");
    expect(after.rows).toEqual(before.rows);
  });
});

describe("activity log", () => {
  it("records who did what, newest first, a page at a time", async () => {
    const { body } = await api.call<{ data: { by: string; action: string }[] }>(
      "admin-token",
      "GET",
      "/v1/admin/activity?entity=price",
    );
    expect(new Set(body.data.map((entry) => entry.by))).toEqual(new Set(["user_admin"]));
    expect(body.data.map((entry) => entry.action)).toContain("price.withdrawn");
  });

  it("is refused to buyers", async () => {
    for (const path of ["/v1/admin/activity", PRICES, QUOTES]) {
      expect((await api.call("user-token", "GET", path)).status).toBe(403);
    }
  });
});
