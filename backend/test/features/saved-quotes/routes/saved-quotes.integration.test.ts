/** Saved quotes and their comparison on real Postgres, wired as in production. */
import { beforeAll, describe, expect, it } from "vitest";
import { bearer } from "../../../../src/testing/test-app.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

type Saved = {
  id: string;
  name: string;
  currentVersion: number;
  versions: { version: number; payablePaise: number }[];
  version: {
    version: number;
    dealerName: string | null;
    lines: { code: string; amountPaise: number }[];
    payablePaise: number;
    complete: boolean;
    audit: { missing: { code: string }[]; fairPrice: { fixed: { lines: { ruleId: number }[] } } };
  };
  code?: string;
};

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const rs = (rupees: number) => rupees * 100;
const quote = (over: object = {}) => ({
  ...{ name: "Deccan, first offer", dealerName: "Deccan Auto", quotedOn: inDays(-1) },
  ...{ variantId: "thar-lx-4wd-at", pincode: "500084", ownerType: "individual" },
  paymentMode: "cash",
  lines: [
    { code: "ex_showroom", amountPaise: rs(15_25_000) },
    { code: "handling", amountPaise: rs(0) },
  ],
  discounts: [{ kind: "cash", amountPaise: rs(20_000) }],
  ...over,
});
const save = async (body: object, key: string = crypto.randomUUID(), token = "user-token") => {
  const response = await api.app.inject({
    method: "POST",
    url: "/v1/saved-quotes",
    headers: { ...bearer(token), "idempotency-key": key },
    payload: body,
  });
  return { status: response.statusCode, body: response.json<Saved>() };
};
const get = (id: string, query = "", token = "user-token") =>
  api.call<Saved>(token, "GET", `/v1/saved-quotes/${id}${query}`);
const revise = (id: string, body: object) =>
  api.call<Saved>("user-token", "POST", `/v1/saved-quotes/${id}/versions`, body);

describe("saving a quote", () => {
  it("keeps an exact copy with its audit, that opens the same on another device", async () => {
    const saved = await save(quote());
    expect(saved.status, JSON.stringify(saved.body)).toBe(201);
    const again = await get(saved.body.id);
    expect(again.body).toEqual(saved.body);
    expect(again.body.version).toMatchObject({
      dealerName: "Deccan Auto",
      lines: quote().lines, // ₹0 handling is still ₹0, not missing
      payablePaise: rs(15_05_000),
      complete: false,
    });
    const { missing, fairPrice } = again.body.version.audit;
    expect(missing.map((charge) => charge.code)).toContain("road_tax");
    expect(missing.map((charge) => charge.code)).not.toContain("handling");
    expect(fairPrice.fixed.lines.some((line) => line.ruleId > 0)).toBe(true);
  });

  it("a retry, also two at once, makes one quote; the key for another quote is refused", async () => {
    const key = crypto.randomUUID();
    const answers = await Promise.all([save(quote(), key), save(quote(), key)]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 201]);
    expect(answers[0].body.id).toBe(answers[1].body.id);
    const other = await save(quote({ name: "Another" }), key);
    expect(other.status).toBe(422);
    expect(other.body.code).toBe("idempotency_key_reused");
  });

  it("refuses what can't be a quote", async () => {
    const status = async (over: object) => (await save(quote(over))).status;
    expect(await status({ quotedOn: inDays(1) })).toBe(422);
    expect(await status({ expiresOn: inDays(-2) })).toBe(400);
    expect(await status({ discounts: [{ kind: "cash", amountPaise: rs(99_00_000) }] })).toBe(422);
    expect(await status({ lines: [...quote().lines, ...quote().lines] })).toBe(400);
    expect(await status({ showroomId: "nowhere" })).toBe(404);
    expect(await status({ variantId: "nothing" })).toBe(404);
  });

  it("nobody else can see, change, compare or remove it", async () => {
    const { id } = (await save(quote())).body;
    expect((await get(id, "", "other-token")).status).toBe(404);
    expect((await get(id, "", "admin-token")).status).toBe(404);
    const path = `/v1/saved-quotes/${id}`;
    const next = { ...quote(), expectedVersion: 1 };
    expect((await api.call("other-token", "POST", `${path}/versions`, next)).status).toBe(404);
    expect((await api.call("other-token", "DELETE", path)).status).toBe(404);
    const theirs = (await save(quote(), undefined, "other-token")).body.id;
    const compared = await api.call("other-token", "POST", "/v1/quote-comparisons", {
      quotes: [id, theirs].map((quoteId) => ({ quoteId, version: 1 })),
    });
    expect(compared.status).toBe(404);
    expect((await get(id)).body.currentVersion).toBe(1);
  });
});

describe("versions", () => {
  it("an edit adds one and leaves the one before as it was", async () => {
    const first = (await save(quote())).body;
    const lines = [{ code: "ex_showroom", amountPaise: rs(15_00_000) }];
    const second = await revise(first.id, { ...quote({ lines }), expectedVersion: 1 });
    expect(second.status).toBe(201);
    expect(second.body.versions.map((v) => v.payablePaise)).toEqual([rs(15_05_000), rs(14_80_000)]);
    expect((await get(first.id, "?version=1")).body.version).toEqual(first.version);
    expect((await get(first.id, "?version=3")).status).toBe(404);
    await expect(
      api.pool.query("UPDATE saved_quote_versions SET payable_paise = 1 WHERE quote_id = $1", [
        first.id,
      ]),
    ).rejects.toThrow(/never changed/);
  });

  it("of two edits at once one wins, and the other is told", async () => {
    const { id } = (await save(quote())).body;
    const edit = (name: string) => revise(id, { ...quote({ name }), expectedVersion: 1 });
    const answers = await Promise.all([edit("one"), edit("two")]);
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409]);
    expect(answers.find((a) => a.status === 409)?.body.code).toBe("stale_version");
    expect((await get(id)).body.currentVersion).toBe(2);
  });

  it("a retried edit isn't stale, and a quote stays with its car", async () => {
    const { id } = (await save(quote())).body;
    const next = { ...quote({ name: "renamed" }), expectedVersion: 1 };
    expect((await revise(id, next)).body.currentVersion).toBe(2);
    expect((await revise(id, next)).body.currentVersion).toBe(2);
    const other = await revise(id, {
      ...quote({ variantId: "nexon-ev-creative-45" }),
      expectedVersion: 2,
    });
    expect(other.body.code).toBe("different_car");
  });
});

describe("lists, comparison and removal", () => {
  it("pages through them, newest first, without the removed", async () => {
    const ids: string[] = [];
    for (let n = 0; n < 22; n += 1) {
      ids.unshift(
        (await save(quote({ name: `q${String(n)}` }), undefined, "editor-token")).body.id,
      );
    }
    await api.call("editor-token", "DELETE", `/v1/saved-quotes/${ids[1] ?? ""}`);
    type Page = { data: { id: string }[]; nextAfter: string | null };
    const page = (after = "") => api.call<Page>("editor-token", "GET", `/v1/saved-quotes${after}`);
    const one = (await page()).body;
    const two = (await page(`?after=${one.nextAfter ?? ""}`)).body;
    expect([...one.data, ...two.data].map((q) => q.id)).toEqual(ids.filter((_, n) => n !== 1));
    expect(two.nextAfter).toBeNull();
  });

  it("compares two, and no longer once one is removed", async () => {
    const a = (await save(quote({ name: "A" }))).body;
    const b = (await save(quote({ name: "B", discounts: [] }))).body;
    const body = { quotes: [a, b].map(({ id }) => ({ quoteId: id, version: 1 })) };
    type Compared = { quotes: { name: string; rank: null; excluded: { code: string }[] }[] };
    const compared = await api.call<Compared>("user-token", "POST", "/v1/quote-comparisons", body);
    expect(compared.status, JSON.stringify(compared.body)).toBe(200);
    expect(compared.body.quotes.map((q) => q.name)).toEqual(["A", "B"]);
    expect(compared.body.quotes[0]?.excluded[0]?.code).toBe("missing_charges");
    expect((await api.call("user-token", "DELETE", `/v1/saved-quotes/${a.id}`)).status).toBe(204);
    expect((await get(a.id)).status).toBe(404);
    expect((await api.call("user-token", "POST", "/v1/quote-comparisons", body)).status).toBe(404);
    const kept = await api.pool.query("SELECT 1 FROM saved_quote_versions WHERE quote_id = $1", [
      a.id,
    ]);
    expect(kept.rowCount).toBe(1); // hidden, not gone
    const one = { quotes: body.quotes.slice(0, 1) };
    expect((await api.call("user-token", "POST", "/v1/quote-comparisons", one)).status).toBe(400);
  });

  it("privacy: is in the account's export, and goes with the account", async () => {
    const { id } = (await save(quote({ name: "Mine" }), undefined, "support-token")).body;
    const data = await api.call("support-token", "GET", "/v1/me/data");
    const text = JSON.stringify(data.body);
    for (const part of ["Mine", "Deccan Auto", "road_tax"]) expect(text).toContain(part);
    await api.call("support-token", "DELETE", "/v1/me");
    const { rows } = await api.pool.query(
      `SELECT q.name, v.dealer_name, q.deleted_at IS NOT NULL AND v.deleted_at IS NOT NULL AS gone
         FROM saved_quotes q JOIN saved_quote_versions v ON v.quote_id = q.id WHERE q.id = $1`,
      [id],
    );
    expect(rows).toEqual([{ name: null, dealer_name: null, gone: true }]);
  });
});
