import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

const QUOTES = "/v1/admin/showroom-offers";
const lakh = (value: number) => Math.round(value * 1_00_000 * 100);

type Version = { id: number; state: string; visibility: string; review: string | null };
type List = { data: Version[]; nextAfter: number | null };
type Refusal = { code: string; detail: string };

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const quote = (exShowroom: number) => ({
  collectedOn: inDays(0),
  source: "dealer_quote",
  charges: [
    { code: "ex_showroom", amountPaise: exShowroom },
    { code: "road_tax", amountPaise: lakh(2.745) },
    { code: "registration", amountPaise: 60_000 },
    { code: "insurance", amountPaise: lakh(0.43) },
  ],
});

/** A showroom of its own for each test, so they run alone and in any order. */
let showrooms = 0;
async function newShowroom(): Promise<string> {
  const id = `record-${String(++showrooms)}`;
  await api.pool.query(
    `INSERT INTO showrooms (id, brand_id, name, address, area, pincode, latitude, longitude, phone)
     SELECT $1, id, $1, 'Kondapur road', 'Kondapur', '500084', 17.4645, 78.364, '+914023456700'
       FROM brands WHERE name = 'Mahindra'`,
    [id],
  );
  return id;
}
const newQuote = (showroomId: string, exShowroom: number, day = 0) => ({
  ...quote(exShowroom),
  showroomId,
  variantId: "thar-lx-4wd-at",
  effectiveFrom: inDays(day),
});
const publish = async (path: string, body: object) => {
  const { status, body: saved } = await api.call<{ id: number }>("admin-token", "POST", path, body);
  expect(status, JSON.stringify(saved)).toBe(201);
  return saved.id;
};
/** Recorded some days ago and approved. */
const established = async (showroomId: string) => {
  const id = await publish(QUOTES, newQuote(showroomId, lakh(15.25), -7));
  await api.approve(id);
  return id;
};
const buyersSee = async (showroomId: string) => {
  const path = `/v1/showrooms/${showroomId}`;
  const { body } = await api.call<{ offers: { id: number }[] }>("user-token", "GET", path);
  return body.offers.map((offer) => offer.id);
};
const versions = async (showroomId: string) => {
  const path = `${QUOTES}?showroomId=${showroomId}`;
  return (await api.call<List>("admin-token", "GET", path)).body.data;
};

describe("quotes", () => {
  it("warns about a slip, corrects it on the same day, and buyers see the right one", async () => {
    const showroom = await newShowroom();
    const typo = newQuote(showroom, lakh(1.549));
    const refused = await api.call<Refusal>("admin-token", "POST", QUOTES, typo);
    expect(refused.body.code).toBe("unusual_amount");
    expect(refused.body.detail).toContain("Ex-showroom");

    const wrong = await publish(QUOTES, { ...typo, confirmUnusual: true });
    await api.approve(wrong);
    const fixed = await publish(`${QUOTES}/${wrong}/correct`, {
      ...quote(lakh(15.49)),
      reason: "Typed a zero too few",
    });
    expect(await buyersSee(showroom)).toEqual([]); // a correction needs its own decision
    await api.approve(fixed);
    expect(await buyersSee(showroom)).toEqual([fixed]);
    expect((await versions(showroom)).map((v) => [v.id, v.state, v.visibility])).toEqual([
      [fixed, "current", "visible"],
      [wrong, "withdrawn", "withdrawn"],
    ]);
  });

  it("withdrawing brings the showroom's earlier quote back; twice is refused", async () => {
    const showroom = await newShowroom();
    const earlier = await established(showroom);
    const wrong = await publish(QUOTES, newQuote(showroom, lakh(15.4)));
    await api.approve(wrong);
    expect(await buyersSee(showroom)).toEqual([wrong]);

    const withdraw = () =>
      api.call<{ reopenedId: number; code: string }>(
        "admin-token",
        "POST",
        `${QUOTES}/${wrong}/withdraw`,
        { reason: "Wrong showroom" },
      );
    expect((await withdraw()).body.reopenedId).toBe(earlier);
    expect(await buyersSee(showroom)).toEqual([earlier]);
    expect((await withdraw()).body.code).toBe("already_withdrawn");
  });

  it("doesn't alert buyers about a quote withdrawn before the alert went out", async () => {
    const showroom = await newShowroom();
    await api.pool.query(
      `INSERT INTO price_checks (user_id, variant_id, pincode, owner_type, payment, fair_low_paise, fair_high_paise)
       VALUES ('user_buyer', 'thar-lx-4wd-at', '500084', 'individual', 'cash', 100, 200)
       ON CONFLICT DO NOTHING`,
    );
    const id = await publish(QUOTES, newQuote(showroom, lakh(15.25), 1));
    await api.approve(id); // its alert waits for tomorrow
    await api.call("admin-token", "POST", `${QUOTES}/${id}/withdraw`, { reason: "Wrong car" });
    await api.pool.query(
      "UPDATE outbox_events SET next_attempt_at = now() WHERE (payload->>'offerId')::bigint = $1",
      [id],
    );
    api.outbox.wake();
    await api.outbox.idle();
    const { rowCount } = await api.pool.query("SELECT 1 FROM notifications WHERE dedupe_key = $1", [
      `new_quote:${String(id)}`,
    ]);
    expect(rowCount).toBe(0);
  });
});
