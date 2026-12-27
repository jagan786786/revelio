/** What buyers paid, on real Postgres, wired as in production. */
import { beforeEach, describe, expect, it } from "vitest";
import { approvedDealer, postOnce, quotation } from "../../../../src/testing/dealer-setup.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const ON_INVOICE = inDays(-5);
const rs = (rupees: number) => rupees * 100;
const LINES = [
  { code: "ex_showroom", amountPaise: rs(15_25_000) },
  { code: "road_tax", amountPaise: rs(2_74_500) },
  { code: "road_safety_cess", amountPaise: rs(5_000) },
  { code: "registration", amountPaise: rs(600) },
  { code: "hsrp", amountPaise: rs(1_100) },
  { code: "smart_card", amountPaise: rs(200) },
  { code: "tcs", amountPaise: rs(15_250) },
  { code: "insurance", amountPaise: rs(42_000) },
];
const TOTAL = LINES.reduce((sum, line) => sum + line.amountPaise, 0);

type Report = { id: string; paidPaise: number; status: string; code?: string };
const saveQuote = async (token = "user-token"): Promise<string> => {
  const saved = await postOnce<{ id: string }>(api, token, "/v1/saved-quotes", {
    ...{ name: "First offer", quotedOn: inDays(-20), lines: LINES },
    ...{ variantId: "thar-lx-4wd-at", pincode: "500084", ownerType: "individual" },
    paymentMode: "cash",
  });
  expect(saved.status, JSON.stringify(saved.body)).toBe(201);
  return saved.body.id;
};
const purchase = (quoteId: string, over: object = {}) => ({
  quote: { type: "saved_quote", quoteId, version: 1 },
  ...{ showroomId: "deccan-auto", lines: LINES },
  discounts: [
    { kind: "cash", amountPaise: rs(5_000) },
    { kind: "exchange", amountPaise: rs(30_000) },
  ],
  ...{ boughtOn: inDays(-5), bookedOn: inDays(-15), deliveredOn: inDays(-3) },
  ...{ evidenceRef: "https://files.example/invoice-of-asha", consent: true },
  ...over,
});
const send = (body: object, { token = "user-token", key }: { token?: string; key?: string } = {}) =>
  postOnce<Report>(api, token, "/v1/purchase-reports", body, key);
const decide = (
  id: string,
  decision: string,
  token = "admin-token",
  expectedVersion = 1,
  read: object = {},
) =>
  api.call<{ code: string }>(token, "POST", `/v1/admin/purchase-reports/${id}/decision`, {
    ...{ decision, expectedVersion },
    ...(decision === "rejected"
      ? { reason: "The invoice is for another car" }
      : { invoiceNo: `INV-${id}`, invoiceDate: ON_INVOICE, quoteConfirmed: true, ...read }),
  });
const observation = async (id: string) => {
  await api.outbox.idle();
  const { rows } = await api.pool.query<Record<string, unknown>>(
    `SELECT quality, payable_paise, quoted_paise, quote_match, delivery_days, city, dealer_id,
            dealer_certain
       FROM market_observations WHERE source_id = $1 AND is_current`,
    [id],
  );
  return rows[0];
};
const figures = async () =>
  (
    await api.pool.query<{ metric: string; sample_size: number }>(
      "SELECT metric, sample_size FROM market_monthly WHERE sample_size > 0 ORDER BY metric",
    )
  ).rows;

describe("telling what was paid", () => {
  it("counts only once approved, apart from quotes, and matched with its quote", async () => {
    const quoteId = await saveQuote();
    const sent = await send(purchase(quoteId), { key: "purchase-key-1" });
    expect(sent.status, JSON.stringify(sent.body)).toBe(201);
    // The exchange money isn't for everyone, so it isn't in the figure.
    expect(sent.body).toMatchObject({ status: "received", paidPaise: TOTAL - rs(5_000) });
    expect(JSON.stringify(sent.body)).not.toContain("invoice-of-asha");
    expect(await observation(sent.body.id)).toBeUndefined();

    const again = await send(purchase(quoteId), { key: "purchase-key-1" });
    expect(again).toMatchObject({ status: 200, body: { id: sent.body.id } });
    expect((await send(purchase(quoteId))).body.code).toBe("already_reported");
    expect((await send(purchase(quoteId), { token: "other-token" })).status).toBe(404);

    expect((await decide(sent.body.id, "approved")).status).toBe(204);
    expect(await observation(sent.body.id)).toEqual({
      ...{ dealer_id: null, dealer_certain: false },
      ...{ quality: "eligible", payable_paise: TOTAL - rs(5_000), quoted_paise: TOTAL },
      ...{ quote_match: "matched", delivery_days: 12, city: "TG-Hyderabad" },
    });
    expect(await figures()).toEqual([
      { metric: "delivery_days", sample_size: 1 },
      { metric: "paid", sample_size: 1 },
    ]);
  });

  it("needs consent, evidence, a day that has been, and a showroom that sells the car", async () => {
    const quoteId = await saveQuote();
    const refused = async (over: object) => (await send(purchase(quoteId, over))).status;
    expect(await refused({ consent: false })).toBe(400);
    expect(await refused({ evidenceRef: "" })).toBe(400);
    expect(await refused({ boughtOn: inDays(1) })).toBe(422);
    expect(await refused({ bookedOn: inDays(-2) })).toBe(400); // delivered before it was booked
    expect(await refused({ showroomId: null })).toBe(400);
    expect(await refused({ showroomId: "nobody" })).toBe(404);
  });

  it("two sends at once store one purchase", async () => {
    const quoteId = await saveQuote();
    const sent = await Promise.all([1, 2, 3].map(() => send(purchase(quoteId))));
    expect(sent.map((one) => one.status).sort()).toEqual([201, 409, 409]);
  });
});

describe("taking it back", () => {
  it("removes the amounts and where the invoice is, and it can be told again", async () => {
    const quoteId = await saveQuote();
    const { id } = (await send(purchase(quoteId))).body;
    await decide(id, "approved");
    expect(await observation(id)).toMatchObject({ quality: "eligible" });

    const withdraw = (token: string) =>
      api.call(token, "POST", `/v1/purchase-reports/${id}/withdraw`);
    expect((await withdraw("other-token")).status).toBe(404);
    expect((await withdraw("user-token")).status).toBe(204);
    expect((await withdraw("user-token")).status).toBe(204);
    expect(await observation(id)).toMatchObject({ quality: "withdrawn", payable_paise: null });
    expect(await figures()).toEqual([]);
    const left = await api.pool.query(
      `SELECT (SELECT evidence_ref FROM purchase_reports) AS evidence,
              (SELECT count(*)::int FROM market_observations WHERE payable_paise IS NOT NULL) AS n`,
    );
    expect(left.rows).toEqual([{ evidence: null, n: 0 }]);
    expect((await decide(id, "approved", "admin-token", 3)).body.code).toBe("stale_version");
    expect((await send(purchase(quoteId))).status).toBe(201);
  });

  it("happens by itself when the account is closed", async () => {
    const { id } = (await send(purchase(await saveQuote()))).body;
    await decide(id, "approved");
    expect(await observation(id)).toMatchObject({ quality: "eligible" });
    expect((await api.call("user-token", "DELETE", "/v1/me")).status).toBe(200);
    expect(await observation(id)).toMatchObject({ quality: "withdrawn", payable_paise: null });
    const { rows } = await api.pool.query("SELECT evidence_ref FROM purchase_reports");
    expect(rows).toEqual([{ evidence_ref: null }]);
  });
});

describe("reviewing", () => {
  it("shows the evidence to reviewers only, and never whose it is", async () => {
    const { id } = (await send(purchase(await saveQuote()))).body;
    const path = "/v1/admin/purchase-reports";
    expect((await api.call("user-token", "GET", path)).status).toBe(403);
    expect((await api.call("editor-token", "GET", path)).status).toBe(403);
    const list = await api.call<{ data: object[] }>("admin-token", "GET", path);
    expect(list.body.data).toMatchObject([
      { id, version: 1, evidenceRef: "https://files.example/invoice-of-asha" },
    ]);
    expect(JSON.stringify(list.body)).not.toContain("user_buyer");

    expect((await decide(id, "rejected")).status).toBe(204);
    expect((await decide(id, "approved", "reviewer-token", 2)).status).toBe(409);
    const mine = await api.call<{ data: object[] }>("user-token", "GET", "/v1/purchase-reports");
    expect(mine.body.data).toMatchObject([
      { status: "rejected", reason: "The invoice is for another car" },
    ]);
  });

  it("nobody approves their own", async () => {
    const quoteId = await saveQuote("admin-token");
    const { id } = (await send(purchase(quoteId), { token: "admin-token" })).body;
    expect((await decide(id, "approved")).body.code).toBe("own_entry");
    expect((await decide(id, "approved", "reviewer-token")).status).toBe(204);
  });
});

describe("which purchase it was", () => {
  it("an invoice counts once, however it is written and whichever quote it was told from", async () => {
    const [first, second] = [
      (await send(purchase(await saveQuote()))).body.id,
      (await send(purchase(await saveQuote()))).body.id,
    ];
    const read = { invoiceNo: "INV / 2026-0412" };
    expect((await decide(first, "approved", "admin-token", 1, read)).status).toBe(204);
    const same = { invoiceNo: "inv/2026/0412" };
    const again = await decide(second, "approved", "admin-token", 1, same);
    expect(again).toMatchObject({ status: 409, body: { code: "invoice_counted" } });
    expect((await decide(second, "approved", "admin-token", 1, { invoiceNo: "//" })).status).toBe(
      400,
    );
    // Taken back, its number is forgotten, and the other one can count.
    await api.call("user-token", "POST", `/v1/purchase-reports/${first}/withdraw`);
    expect((await decide(second, "approved", "admin-token", 1, same)).status).toBe(204);
    const { rows } = await api.pool.query("SELECT id, invoice_key FROM purchase_reports");
    expect(rows).toContainEqual({ id: first, invoice_key: null });
  });

  it("a wrong date from the buyer doesn't make one invoice two, and the next year's is another", async () => {
    // The buyers say 31 March and 1 April; the invoice says 1 April both times.
    const on = (boughtOn: string) => ({ boughtOn, bookedOn: null, deliveredOn: null });
    const ids: string[] = [];
    for (const day of ["2026-03-31", "2026-04-01", "2025-04-01"]) {
      ids.push((await send(purchase(await saveQuote(), on(day)))).body.id);
    }
    const [march = "", april = "", yearBefore = ""] = ids;
    const read = (invoiceDate: string) => ({ invoiceNo: "INV-1001", invoiceDate });
    const approve = (id: string, day: string) =>
      decide(id, "approved", "admin-token", 1, read(day));
    expect((await approve(march, "2026-04-01")).status).toBe(204);
    expect((await approve(april, "2026-04-01")).body.code).toBe("invoice_counted");
    expect((await approve(yearBefore, "2025-04-01")).status).toBe(204);
    // It counts in the month on the invoice, not in the one the buyer said.
    const { rows } = await api.pool.query("SELECT bought_on, invoice_date FROM purchase_reports");
    expect(rows).toContainEqual({ bought_on: "2026-03-31", invoice_date: "2026-04-01" });
    await api.outbox.idle();
    const month = await api.pool.query(
      "SELECT observed_on FROM market_observations WHERE source_id = $1 AND is_current",
      [march],
    );
    expect(month.rows).toEqual([{ observed_on: "2026-04-01" }]);
  });

  it("the date on the invoice is needed, can't be in the future, and isn't the buyer's to send", async () => {
    const sent = await send(purchase(await saveQuote(), { invoiceDate: ON_INVOICE }));
    expect(sent.status).toBe(400);
    const { id } = (await send(purchase(await saveQuote()))).body;
    const approve = (read: object) => decide(id, "approved", "admin-token", 1, read);
    expect((await approve({ invoiceDate: undefined })).status).toBe(400);
    expect((await approve({ invoiceDate: inDays(1) })).status).toBe(422);
  });

  it("showrooms of one dealer number their invoices together", async () => {
    await approvedDealer(api, "editor-token", ["deccan-auto", "metro-motors"]);
    const at = async (showroomId: string) =>
      (await send(purchase(await saveQuote(), { showroomId }))).body.id;
    const read = { invoiceNo: "D-9" };
    const [one, other, elsewhere] = [
      ...[await at("deccan-auto"), await at("metro-motors"), await at("city-motors")],
    ] as [string, string, string];
    expect((await decide(one, "approved", "admin-token", 1, read)).status).toBe(204);
    const again = await decide(other, "approved", "admin-token", 1, read);
    expect(again.body.code).toBe("invoice_counted");
    expect((await decide(elsewhere, "approved", "admin-token", 1, read)).status).toBe(204);
  });

  it("an invoice stays the dealer's who wrote it when the showroom goes to another", async () => {
    const { branches } = await approvedDealer(api, "editor-token", ["deccan-auto", "metro-motors"]);
    const at = async (showroomId: string) =>
      (await send(purchase(await saveQuote(), { showroomId }))).body.id;
    const approve = (id: string) => decide(id, "approved", "admin-token", 1, { invoiceNo: "D-10" });
    expect((await approve(await at("deccan-auto"))).status).toBe(204);

    const ended = await api.call(
      ...([
        "admin-token",
        "POST",
        `/v1/admin/dealer-branches/${branches[0] ?? ""}/decision`,
      ] as const),
      { decision: "rejected", version: 2, reason: "sold to another dealer" },
    );
    expect(ended.status, JSON.stringify(ended.body)).toBe(204);
    await approvedDealer(api, "reviewer-token", ["deccan-auto", "city-motors"]);
    // The new dealer's own D-10, from another showroom, is another invoice.
    expect((await approve(await at("city-motors"))).status).toBe(204);
    // The first dealer's D-10 is still that one, whoever has the showroom it was written in.
    expect((await approve(await at("metro-motors"))).body.code).toBe("invoice_counted");
  });

  it("who wrote an invoice is decided once, and the database itself refuses it twice", async () => {
    const { branches, dealerId } = await approvedDealer(api, "editor-token", [
      ...["deccan-auto", "metro-motors"],
    ]);
    const { id } = (await send(purchase(await saveQuote()))).body;
    expect((await decide(id, "approved", "admin-token", 1, { invoiceNo: "D-11" })).status).toBe(
      204,
    );
    const ended = await api.call(
      ...([
        "admin-token",
        "POST",
        `/v1/admin/dealer-branches/${branches[0] ?? ""}/decision`,
      ] as const),
      { decision: "rejected", version: 2, reason: "sold to another dealer" },
    );
    expect(ended.status).toBe(204);
    const { rows } = await api.pool.query(
      `SELECT r.seller_dealer_id, o.dealer_id FROM purchase_reports r
         JOIN market_origins o ON o.source_id = r.id::text`,
    );
    expect(rows).toEqual([{ seller_dealer_id: dealerId, dealer_id: dealerId }]);

    // Past the comparison altogether: the index holds, over the dealer's other showroom.
    const other = (await send(purchase(await saveQuote(), { showroomId: "metro-motors" }))).body.id;
    await expect(
      api.pool.query(
        `UPDATE purchase_reports x
            SET status = 'approved', invoice_key = y.invoice_key, invoice_date = y.invoice_date,
                seller_dealer_id = y.seller_dealer_id, reviewed_by = 'x', reviewed_at = now()
           FROM purchase_reports y WHERE x.id = $1 AND y.id = $2`,
        [other, id],
      ),
    ).rejects.toMatchObject({ constraint: "purchase_reports_invoice_once_a_dealer_idx" });
  });

  it("two reviewers at once can't count one invoice twice", async () => {
    const ids = [
      (await send(purchase(await saveQuote()))).body.id,
      (await send(purchase(await saveQuote()))).body.id,
    ];
    const read = { invoiceNo: "77" };
    const done = await Promise.all(
      ids.map((id, n) =>
        decide(id, "approved", n === 0 ? "admin-token" : "reviewer-token", 1, read),
      ),
    );
    expect(done.map((one) => one.status).sort()).toEqual([204, 409]);
  });

  it("a saved quote says nothing about a dealer until the reviewer saw that it is theirs", async () => {
    const { id } = (await send(purchase(await saveQuote()))).body;
    await decide(id, "approved", "admin-token", 1, { quoteConfirmed: false });
    expect(await observation(id)).toMatchObject({
      ...{ quality: "eligible", quote_match: "unconfirmed_quote" },
    });
  });

  it("a quote of another showroom isn't the one they accepted", async () => {
    const quoteId = await saveQuote();
    await api.pool.query("UPDATE saved_quote_versions SET showroom_id = 'metro-motors'");
    expect((await send(purchase(quoteId))).body.code).toBe("unknown_quote");
    expect((await send(purchase(quoteId, { showroomId: "metro-motors" }))).status).toBe(201);
    const list = await api.call<{ data: object[] }>(
      ...(["admin-token", "GET", "/v1/admin/purchase-reports"] as const),
    );
    expect(list.body.data).toMatchObject([{ quotedBy: "Metro Motors" }]);
  });
});

it("a chosen private offer says itself where it was bought and what was quoted", async () => {
  const { branches, dealerId } = await approvedDealer(api, "editor-token", ["deccan-auto"]);
  const car = { variantId: "thar-lx-4wd-at", pincode: "500084", ownerType: "individual" };
  const deadline = new Date(Date.now() + 48 * 3_600_000).toISOString();
  type Asked = { id: string; branches: { id: string }[] };
  const asked = await postOnce<Asked>(api, "user-token", "/v1/quote-requests", {
    ...{ ...car, paymentMode: "cash", deadline, branchIds: branches },
  });
  const responseId = asked.body.branches[0]?.id ?? "";
  const answered = await api.call(
    ...(["editor-token", "POST", `/v1/dealer/requests/${responseId}/responses`] as const),
    quotation(rs(15_00_000), inDays(10)),
  );
  expect(answered.status, JSON.stringify(answered.body)).toBe(201);
  const quote = { type: "private_offer", requestId: asked.body.id };
  const body = purchase("", { quote, showroomId: null, boughtOn: inDays(0), deliveredOn: null });
  expect((await send(body)).status).toBe(404); // not chosen yet
  const chosen = await api.call(
    "user-token",
    "POST",
    `/v1/quote-requests/${asked.body.id}/select`,
    {
      ...{ responseId, version: 1, buyerName: "Asha Rao", phone: "9849012345", consent: true },
    },
  );
  expect(chosen.status, JSON.stringify(chosen.body)).toBeLessThan(300);

  const sent = await send(body);
  expect(sent.body).toMatchObject({ showroomName: "Deccan Auto" });
  // Before staff get to it, another dealer takes the showroom over. The offer was the first one's.
  const ended = await api.call(
    ...([
      "admin-token",
      "POST",
      `/v1/admin/dealer-branches/${branches[0] ?? ""}/decision`,
    ] as const),
    { decision: "rejected", version: 2, reason: "sold to another dealer" },
  );
  expect(ended.status, JSON.stringify(ended.body)).toBe(204);
  await approvedDealer(api, "reviewer-token", ["deccan-auto"]);
  await decide(sent.body.id, "approved", "admin-token", 1, { invoiceDate: inDays(0) });
  // The dealer's paper had fewer charges, so this purchase says nothing about its accuracy.
  const { rows } = await api.pool.query(
    "SELECT dealer_id, dealer_certain FROM market_origins WHERE source_id = $1",
    [sent.body.id],
  );
  expect(rows).toEqual([{ dealer_id: dealerId, dealer_certain: true }]);
  expect(await observation(sent.body.id)).toMatchObject({
    ...{
      ...{ dealer_id: dealerId, dealer_certain: true },
      quote_match: "changed_package",
      quoted_paise: rs(15_00_000 + 2_74_500 + 600 + 42_000 - 20_000),
    },
  });
});
