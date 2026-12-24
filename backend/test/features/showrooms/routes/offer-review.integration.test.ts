import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const QUOTES = "/v1/admin/showroom-offers";
type Refusal = { code: string; detail: string };
type Saved = Refusal & { id: number; version: number };
type Review = { decision: string; evidenceRef: string | null; reviewerId: string; offerId: number };

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

let showroomId = "";
let offerId = 0;
let count = 0;
const quoteFor = (showroom: string) => ({
  showroomId: showroom,
  variantId: "thar-lx-4wd-at",
  effectiveFrom: inDays(0),
  collectedOn: inDays(0),
  source: "dealer_quote",
  confirmUnusual: true,
  charges: ["ex_showroom", "road_tax", "registration", "insurance"].map((code) => ({
    code,
    amountPaise: 1_00_000_00,
  })),
});
beforeEach(async () => {
  showroomId = `review-${String(++count)}`;
  await api.pool.query(
    `INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude, phone)
     SELECT $1, id, $1, 'Kondapur road', 'Kondapur', '500084', 17.4645, 78.364, '+914023456700'
       FROM brands WHERE name = 'Mahindra'`,
    [showroomId],
  );
  // Not through the API: its limit on writes a minute is for people.
  const { rows } = await api.pool.query<{ id: number }>(
    `INSERT INTO showroom_offers (showroom_id, variant_id, valid_during, source, collected_on, created_by)
     VALUES ($1, 'thar-lx-4wd-at', daterange($2::date, NULL), 'dealer_quote', $2::date, 'user_editor')
     RETURNING id`,
    [showroomId, inDays(0)],
  );
  offerId = rows[0]?.id ?? 0;
});

const review = (body: object, token = "admin-token", id = offerId) =>
  api.call<Saved>(token, "POST", `${QUOTES}/${String(id)}/reviews`, body);
const approval = { decision: "approved", version: 1, evidenceRef: "drive:proforma-42" };
const seenByBuyers = async () => {
  const path = `/v1/showrooms/${showroomId}`;
  const { body } = await api.call<{ offers: { id: number }[] }>("user-token", "GET", path);
  return body.offers.some((offer) => offer.id === offerId);
};
const decisions = async () =>
  (
    await api.pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM offer_reviews WHERE offer_id = $1",
      [offerId],
    )
  ).rows[0]?.n;

describe("reviewing a quote", () => {
  it("buyers see it once it is approved, and not after it is rejected", async () => {
    expect(await seenByBuyers()).toBe(false);
    const approved = await review(approval);
    expect(approved.status, JSON.stringify(approved.body)).toBe(201);
    expect(await seenByBuyers()).toBe(true);

    const { version } = approved.body;
    const rejected = await review({
      decision: "rejected",
      version,
      reason: "The proforma is fake",
    });
    expect(rejected.status).toBe(201);
    expect(await seenByBuyers()).toBe(false);
    expect(await decisions()).toBe(2); // the first decision is still on record
  });

  it("refuses a decision made on an older version, and saves nothing", async () => {
    await review(approval);
    const stale = await review({ decision: "rejected", version: 1, reason: "Too late" });
    expect([stale.status, stale.body.code]).toEqual([409, "offer_changed"]);
    expect(await decisions()).toBe(1);
    expect(await seenByBuyers()).toBe(true);
  });

  it("two reviewers at once: one decision counts, the other is told", async () => {
    const both = await Promise.all([
      review(approval),
      review({ decision: "rejected", version: 1, reason: "Looks wrong" }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await decisions()).toBe(1);
    const log = await api.pool.query(
      "SELECT 1 FROM admin_activity WHERE entity_type = 'quote' AND entity_id = $1",
      [String(offerId)],
    );
    expect(log.rowCount).toBe(1);
  });

  it("a correction starts without a decision, and the old one keeps its own", async () => {
    await review(approval);
    const { showroomId: _s, variantId: _v, effectiveFrom: _e, ...right } = quoteFor(showroomId);
    const path = `${QUOTES}/${String(offerId)}/correct`;
    const corrected = await api.call<Saved>("editor-token", "POST", path, {
      ...right,
      reason: "Typo",
    });
    expect(corrected.status, JSON.stringify(corrected.body)).toBe(201);
    expect((await review(approval)).body.code).toBe("already_withdrawn"); // of the wrong one

    const newId = corrected.body.id;
    expect(await seenByBuyers()).toBe(false);
    const list = `${QUOTES}/${String(newId)}/reviews`;
    const { body } = await api.call<{ data: Review[] }>("admin-token", "GET", list);
    expect(body.data.map((r) => [r.offerId, r.decision])).toEqual([[offerId, "approved"]]);
    const waiting = await api.call<{ data: { id: number; review: string | null }[] }>(
      "editor-token",
      "GET",
      `${QUOTES}?showroomId=${showroomId}&review=waiting`,
    );
    expect(waiting.body.data).toMatchObject([{ id: newId, review: null, version: 1 }]);
    expect((await review(approval, "admin-token", newId)).status).toBe(201);
  });

  it("announces a correction when the deal it corrects never reached buyers", async () => {
    const announced = async (id: number) =>
      (
        await api.pool.query(
          "SELECT 1 FROM outbox_events WHERE kind = 'showroom.offer_published' AND payload->>'offerId' = $1",
          [String(id)],
        )
      ).rowCount;
    const correct = async () => {
      const { showroomId: _s, variantId: _v, effectiveFrom: _e, ...right } = quoteFor(showroomId);
      const path = `${QUOTES}/${String(offerId)}/correct`;
      const saved = await api.call<Saved>("editor-token", "POST", path, {
        ...right,
        reason: "Typo",
      });
      expect(saved.status, JSON.stringify(saved.body)).toBe(201);
      return saved.body.id;
    };
    await review(approval);
    const corrected = await correct();
    // Taken back the day before it started; the correction is approved once it has.
    await api.pool.query("UPDATE showroom_offers SET withdrawn_at = $2::date WHERE id = $1", [
      offerId,
      inDays(-1),
    ]);
    await review(approval, "admin-token", corrected);
    expect(await announced(corrected)).toBe(1);

    // This one was seen by buyers, so its correction isn't news.
    offerId = corrected;
    const again = await correct();
    await review(approval, "admin-token", again);
    expect(await announced(again)).toBe(0);
  });

  it("only reviewers decide or open the evidence", async () => {
    await review(approval);
    for (const token of ["editor-token", "support-token", "user-token"]) {
      expect((await review(approval, token)).status).toBe(403);
      const path = `${QUOTES}/${String(offerId)}/reviews`;
      expect((await api.call(token, "GET", path)).status).toBe(403);
    }
    // …and it isn't in anything others can read.
    const pages = await Promise.all([
      api.call("editor-token", "GET", `${QUOTES}?showroomId=${showroomId}`),
      api.call("user-token", "GET", `/v1/showrooms/${showroomId}`),
      api.call("admin-token", "GET", "/v1/admin/activity"),
    ]);
    expect(JSON.stringify(pages)).not.toContain("proforma-42");
  });

  it("asks for evidence with a yes and a reason with a no", async () => {
    expect((await review({ decision: "approved", version: 1 })).status).toBe(400);
    expect((await review({ decision: "rejected", version: 1 })).status).toBe(400);
    expect((await review(approval, "admin-token", 999_999)).status).toBe(404);
  });

  it("won't approve what buyers couldn't be shown", async () => {
    await api.pool.query("UPDATE showroom_offers SET collected_on = $2 WHERE id = $1", [
      offerId,
      inDays(-46),
    ]);
    expect((await review(approval)).body.code).toBe("cannot_approve");
    await api.pool.query("UPDATE showroom_offers SET collected_on = $2 WHERE id = $1", [
      offerId,
      inDays(0),
    ]);
    await api.pool.query("UPDATE showrooms SET is_active = false WHERE id = $1", [showroomId]);
    expect((await review(approval)).body.code).toBe("cannot_approve");
    expect(await decisions()).toBe(0);
  });

  it("the decision, the log and the alert are saved together or not at all", async () => {
    await api.pool.query("ALTER TABLE outbox_events RENAME TO outbox_down");
    try {
      expect((await review(approval)).status).toBe(500);
    } finally {
      await api.pool.query("ALTER TABLE outbox_down RENAME TO outbox_events");
    }
    expect(await decisions()).toBe(0);
    expect(await seenByBuyers()).toBe(false);
  });
});

describe("the quote an alert was about", () => {
  const status = () =>
    api.call<{ status: string }>("", "GET", `/v1/showroom-offers/${String(offerId)}`);

  it("is unknown until it is approved, then available, expired or withdrawn", async () => {
    expect((await status()).status).toBe(404);
    await review(approval);
    expect((await status()).body.status).toBe("available");
    await api.pool.query("UPDATE showroom_offers SET collected_on = $2 WHERE id = $1", [
      offerId,
      inDays(-46),
    ]);
    expect((await status()).body.status).toBe("expired");
    await api.call("editor-token", "POST", `${QUOTES}/${String(offerId)}/withdraw`, {
      reason: "Sold out",
    });
    expect((await status()).body.status).toBe("withdrawn");
  });
});
