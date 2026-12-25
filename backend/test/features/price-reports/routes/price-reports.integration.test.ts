/** A wrong price, from the buyer's report to the answer, on real Postgres. */
import { beforeAll, describe, expect, it } from "vitest";
import { bearer } from "../../../../src/testing/test-app.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

type Report = {
  id: string;
  reference: string;
  status: string;
  answer: string | null;
  version?: number;
  offerId: number | null;
  replacementOfferId: number | null;
  code?: string;
};

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const wrong = (over: object = {}) => ({
  ...{ variantId: "thar-lx-4wd-at", pincode: "500084", ownerType: "individual" },
  ...{ paymentMode: "cash", chargeCode: "road_tax", shownPaise: 2_74_500_00 },
  ...{ expectedPaise: 2_50_000_00, message: "My cousin Ravi paid less" },
  subject: { type: "fair_price" },
  ...over,
});
const quoteOf = (offerId: number) => ({ type: "showroom_quote", offerId });
const report = async (body: object, key: string = crypto.randomUUID(), token = "user-token") => {
  const response = await api.app.inject({
    method: "POST",
    url: "/v1/price-reports",
    headers: { ...bearer(token), "idempotency-key": key },
    payload: body,
  });
  return { status: response.statusCode, body: response.json<Report>() };
};
const mine = async (id: string, token = "user-token") =>
  (await api.call<{ data: Report[] }>(token, "GET", "/v1/price-reports")).body.data.find(
    (one) => one.id === id,
  );
const answer = async (id: string, body: object, token = "admin-token") => {
  const response = await api.call<Report>(token, "PATCH", `/v1/admin/price-reports/${id}`, body);
  api.outbox.wake();
  await api.outbox.idle();
  return response;
};
const told = async (id: string) =>
  (
    await api.pool.query<{ title: string }>(
      "SELECT title FROM notifications WHERE dedupe_key LIKE $1 ORDER BY created_at, title",
      [`price_report:${id}:%`],
    )
  ).rows.map((row) => row.title);

describe("reporting a wrong price", () => {
  it("gives a reference, once, however often it is sent", async () => {
    const key = crypto.randomUUID();
    const answers = await Promise.all([report(wrong(), key), report(wrong(), key)]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 201]);
    expect(answers[0].body.reference).toMatch(/^R-[A-Z2-9]{8}$/);
    expect(answers[0].body).toEqual(answers[1].body);
    expect((await report(wrong({ shownPaise: 1 }), key)).status).toBe(422);
  });

  it("refuses an unknown car, a quote for another car, and somebody else's saved quote", async () => {
    expect((await report(wrong({ variantId: "nothing" }))).status).toBe(404);
    expect((await report(wrong({ subject: quoteOf(999_999) }))).status).toBe(404);
    const quoteId = crypto.randomUUID();
    expect(
      (await report(wrong({ subject: { type: "saved_quote", quoteId, version: 1 } }))).status,
    ).toBe(404);
  });
});

describe("a showroom's quote that buyers haven't seen", () => {
  const unseen = async (review: string, from: number) =>
    (
      await api.pool.query<{ id: number }>(
        `INSERT INTO showroom_offers (showroom_id, variant_id, owner_type, valid_during, source,
                                      collected_on, created_by)
         SELECT showroom_id, 'nexon-creative-plus', owner_type, daterange($1::date, $2::date),
                source, $1::date, 'user_x'
           FROM showroom_offers ORDER BY id LIMIT 1 RETURNING id`,
        [inDays(from), inDays(from + 5)],
      )
    ).rows.map(async ({ id }) => {
      if (review === "approved") await api.approve(id);
      return id;
    })[0];
  const about = (offerId: number | undefined) =>
    report(
      wrong({ variantId: "nexon-creative-plus", subject: quoteOf(offerId ?? 0) }),
      undefined,
      "reviewer-token",
    );

  it("is as unknown as one that doesn't exist", async () => {
    const nothing = await about(999_999);
    for (const [review, from] of [
      ["pending", -200],
      ["approved", 200],
    ] as const) {
      const hidden = await about(await unseen(review, from));
      expect(hidden.status).toBe(404);
      expect(hidden.body).toMatchObject({ code: "unknown_subject" });
      expect(JSON.stringify(hidden.body)).not.toMatch(/motors|auto|hyundai/i);
      expect({ ...hidden.body, requestId: "" }).toEqual({ ...nothing.body, requestId: "" });
    }
  });

  it("also one whose approval was taken back before it started", async () => {
    const offerId = (await unseen("approved", 1)) ?? 0; // from tomorrow
    const { rows } = await api.pool.query<{ version: number }>(
      "SELECT version FROM showroom_offers WHERE id = $1",
      [offerId],
    );
    const rejected = await api.call(
      "reviewer-token",
      "POST",
      `/v1/admin/showroom-offers/${String(offerId)}/reviews`,
      { decision: "rejected", version: rows[0]?.version, reason: "wrong car" },
    );
    expect(rejected.status).toBe(201);
    // Two weeks later.
    await api.pool.query(
      "UPDATE offer_reviews SET reviewed_at = reviewed_at - interval '14 days' WHERE offer_id = $1",
      [offerId],
    );
    await api.pool.query(
      `UPDATE showroom_offers SET valid_during = daterange($2::date, $3::date), collected_on = $2
        WHERE id = $1`,
      [offerId, inDays(-13), inDays(-10)],
    );
    expect((await about(offerId)).status).toBe(404);
  });

  it("also one of a showroom that was closed all the time", async () => {
    const offerId = await unseen("approved", 0);
    const { rows } = await api.pool.query<{ showroom_id: string }>(
      "SELECT showroom_id FROM showroom_offers WHERE id = $1",
      [offerId],
    );
    const showroom = rows[0]?.showroom_id;
    const closedSince = (when: string) =>
      api.pool.query(
        `WITH gone AS (UPDATE showroom_activity SET active = false WHERE showroom_id = $1)
         INSERT INTO showroom_activity (showroom_id, active, since)
         SELECT $1, false, now() - $2::interval`,
        [showroom, when],
      );
    await closedSince("0 days");
    expect((await about(offerId)).status).toBe(404);
    // Open for a while since: buyers have seen it.
    await api.pool.query("UPDATE showrooms SET is_active = false WHERE id = $1", [showroom]);
    await api.pool.query("UPDATE showrooms SET is_active = true WHERE id = $1", [showroom]);
    await api.pool.query("UPDATE showrooms SET is_active = false WHERE id = $1", [showroom]);
    expect((await about(offerId)).status).toBe(201);
    await api.pool.query("UPDATE showrooms SET is_active = true WHERE id = $1", [showroom]);
    await api.pool.query(
      "UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'x x' WHERE id = $1",
      [offerId],
    );
    await api.pool.query(
      "UPDATE showroom_activity SET active = true, since = since - interval '30 days' WHERE showroom_id = $1",
      [showroom],
    );
  });

  it("can still be reported once it was shown, also after it ended", async () => {
    const offerId = await unseen("approved", 0);
    expect((await about(offerId)).status).toBe(201);
    await api.pool.query(
      `UPDATE showroom_offers SET valid_during = daterange($2::date, $3::date), collected_on = $2
        WHERE id = $1`,
      [offerId, inDays(-9), inDays(-4)],
    );
    await api.pool.query(
      "UPDATE offer_reviews SET reviewed_at = now() - interval '8 days' WHERE offer_id = $1",
      [offerId],
    );
    expect((await about(offerId)).status).toBe(201);
  });
});

it("a saved quote goes with a report about that car and purchase only", async () => {
  const saved = await api.app.inject({
    method: "POST",
    url: "/v1/saved-quotes",
    headers: { ...bearer("editor-token"), "idempotency-key": crypto.randomUUID() },
    payload: {
      ...{ name: "Mine", quotedOn: inDays(-1), variantId: "thar-lx-4wd-at", pincode: "500084" },
      ...{ ownerType: "individual", paymentMode: "cash" },
      lines: [{ code: "ex_showroom", amountPaise: 15_25_000_00 }],
    },
  });
  const subject = { type: "saved_quote", quoteId: saved.json<{ id: string }>().id, version: 1 };
  const send = async (over: object) =>
    (await report(wrong({ subject, ...over }), undefined, "editor-token")).status;
  expect(await send({ variantId: "nexon-creative-plus" })).toBe(404);
  expect(await send({ pincode: "500081" })).toBe(404);
  expect(await send({ ownerType: "company" })).toBe(404);
  expect(await send({ paymentMode: "loan" })).toBe(404);
  expect(await send({})).toBe(201);
});

describe("my reports", () => {
  it("are all there, a page at a time, and only mine", async () => {
    await api.pool.query(
      `INSERT INTO price_reports (reference, user_id, idempotency_key, variant_id, pincode,
                                  owner_type, payment_mode, charge_code, shown_paise)
       SELECT 'R-PAGE' || lpad(n::text, 4, '0'), 'user_support', 'page-key-' || n, 'thar-lx-4wd-at',
              '500084', 'individual', 'cash', 'total', 100
         FROM generate_series(1, 60) n`,
    );
    const seen: string[] = [];
    let after: string | null = null;
    do {
      const query: string = after ? `?after=${after}` : "";
      const page: { body: { data: Report[]; nextAfter: string | null } } = await api.call(
        "support-token",
        "GET",
        `/v1/price-reports${query}`,
      );
      expect(page.body.data.length).toBeLessThanOrEqual(25);
      seen.push(...page.body.data.map((one) => one.reference));
      after = page.body.nextAfter;
    } while (after);
    expect(seen).toHaveLength(60);
    expect(new Set(seen).size).toBe(60);
  });
});

it("a report is about one thing, and says which", async () => {
  const quoteId = crypto.randomUUID();
  for (const subject of [
    undefined,
    { type: "showroom_quote" },
    { type: "showroom_quote", offerId: 1, quoteId, version: 1 },
    { type: "saved_quote", offerId: 1 },
  ]) {
    const response = await report({ ...wrong(), subject }, undefined, "support-token");
    expect(response.status).toBe(400);
  }
});

describe("answering", () => {
  it("staff see the amounts but not who sent them; the buyer follows it to the answer", async () => {
    const { id } = (await report(wrong())).body;
    const all = await api.call<{ data: Report[] }>(
      "editor-token",
      "GET",
      "/v1/admin/price-reports",
    );
    const seen = all.body.data.find((one) => one.id === id);
    expect(seen?.version).toBe(1);
    expect(JSON.stringify(all.body)).not.toContain("user_buyer");
    expect((await api.call("support-token", "GET", "/v1/admin/price-reports")).status).toBe(403);
    expect((await api.call("user-token", "GET", "/v1/admin/price-reports")).status).toBe(403);

    expect((await answer(id, { expectedVersion: 1, status: "in_review" })).status).toBe(204);
    expect((await mine(id))?.status).toBe("in_review");
    // Somebody else had the page open already.
    const late = await answer(id, { expectedVersion: 1, status: "not_changed", answer: "No." });
    expect(late.body.code).toBe("stale_version");
    // No answer, no end.
    expect((await answer(id, { expectedVersion: 2, status: "corrected" })).status).toBe(400);
    const done = { expectedVersion: 2, status: "corrected", answer: "The slab was wrong." };
    expect((await answer(id, done)).status).toBe(204);
    expect(await mine(id)).toMatchObject({ status: "corrected", answer: "The slab was wrong." });
    expect(await mine(id, "other-token")).toBeUndefined();

    await api.pool.query("UPDATE outbox_events SET delivered_at = NULL, next_attempt_at = now()");
    api.outbox.wake();
    await api.outbox.idle();
    expect((await told(id)).sort()).toEqual(["Price corrected", "We’re checking the price"]);
  });

  it("links a wrong showroom quote to the one that replaced it", async () => {
    const { rows } = await api.pool.query<{ id: number }>(
      `SELECT id FROM showroom_offers
        WHERE variant_id = 'thar-lx-4wd-at' AND review = 'approved' AND valid_during @> now()::date
        ORDER BY id LIMIT 1`,
    );
    const offerId = rows[0]?.id ?? 0;
    const sent = await report(wrong({ subject: quoteOf(offerId) }));
    expect(sent.status, JSON.stringify(sent.body)).toBe(201);
    const { id } = sent.body;
    expect((await mine(id))?.replacementOfferId).toBeNull();
    await api.pool.query(
      "UPDATE showroom_offers SET withdrawn_at = now(), withdrawn_reason = 'typo' WHERE id = $1",
      [offerId],
    );
    const next = await api.pool.query<{ id: number }>(
      `INSERT INTO showroom_offers (showroom_id, variant_id, owner_type, valid_during, source,
                                    collected_on, created_by, review, replaces_id)
       SELECT showroom_id, variant_id, owner_type, valid_during, source, collected_on, 'user_x',
              'approved', id FROM showroom_offers WHERE id = $1 RETURNING id`,
      [offerId],
    );
    expect(await mine(id)).toMatchObject({ offerId, replacementOfferId: next.rows[0]?.id });
    // Ended since: a link to it would find nothing.
    await api.pool.query(
      `UPDATE showroom_offers SET valid_during = daterange(lower(valid_during), $2::date)
        WHERE id = $1`,
      [next.rows[0]?.id, inDays(0)],
    );
    expect((await mine(id))?.replacementOfferId).toBeNull();
  });

  it("privacy: the message goes with the account", async () => {
    const { id } = (await report(wrong(), undefined, "other-token")).body;
    const exported = await api.call("other-token", "GET", "/v1/me/data");
    expect(JSON.stringify(exported.body)).toContain("My cousin Ravi");
    await api.call("other-token", "DELETE", "/v1/me");
    const kept = await api.pool.query("SELECT message FROM price_reports WHERE id = $1", [id]);
    expect(kept.rows).toEqual([{ message: null }]);
    expect((await answer(id, { expectedVersion: 1, status: "in_review" })).status).toBe(404);
  });
});
