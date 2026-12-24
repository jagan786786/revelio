import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const CAR = "thar-lx-4wd-at";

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
  return api.close;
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
