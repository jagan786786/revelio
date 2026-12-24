import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Problem = { code: string; detail: string };
type Report = { saved: boolean; rows: { ok: boolean; problem: string | null; unusual: boolean }[] };
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const post = <T = Problem & { id: number }>(path: string, body: object = {}) =>
  api.call<T>("admin-token", "POST", `/v1/admin/${path}`, body);
const rupees = (amount: number) => amount * 100;

describe("prices that need a second look", () => {
  const car = {
    brand: "Kia",
    model: "Seltos",
    name: "HTX",
    fuel: "petrol",
    transmission: "manual",
  };
  const price = { stateCode: "TG", source: "Kia price list", effectiveFrom: inDays(0) };

  it("asks about a car's first price, and about a start in the past", async () => {
    await post("variants", car);
    const first = { ...price, variantId: "seltos-htx", amountPaise: rupees(15_00_000) };
    const asked = await post("ex-showroom-prices", first);
    expect(asked.body.code).toBe("unusual_amount");
    expect(asked.body.detail).toContain("first price");
    expect((await post("ex-showroom-prices", { ...first, confirmUnusual: true })).status).toBe(201);

    const past = { ...price, variantId: "creta-sx-o", amountPaise: rupees(16_30_000) };
    const backdated = await post("ex-showroom-prices", { ...past, effectiveFrom: inDays(-20) });
    expect(backdated.body.detail).toContain("in the past");
  });

  it("a yes counts only for the warning it answered", async () => {
    // Another person: each has their own limit on writes a minute.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
    const send = <T = Problem & { id: number }>(path: string, body: object) =>
      api.call<T>("editor-token", "POST", `/v1/admin/${path}`, body);
    await send("variants", { ...car, name: "GTX" });
    const mine = { ...price, variantId: "seltos-gtx" };
    await send("ex-showroom-prices", {
      ...mine,
      amountPaise: rupees(15_00_000),
      confirmUnusual: true,
    });
    const odd = { ...mine, amountPaise: rupees(19_00_000), effectiveFrom: inDays(10) };
    const first = await send("ex-showroom-prices", odd);
    expect(first.body.detail).toContain("15,00,000");

    // Someone else publishes a price in between, so the comparison is no longer the one read.
    const between = { ...mine, amountPaise: rupees(13_00_000), effectiveFrom: inDays(5) };
    expect((await send("ex-showroom-prices", between)).status).toBe(201);
    const yes = { ...odd, confirmUnusual: true };
    const again = await send("ex-showroom-prices", { ...yes, reviewedWarning: first.body.detail });
    expect(again.body).toMatchObject({ code: "unusual_amount" });
    expect(again.body.detail).toContain("13,00,000");
    const saved = await send("ex-showroom-prices", {
      ...yes,
      reviewedWarning: again.body.detail,
    });
    expect(saved.status).toBe(201);

    // The same for a row in a file, and for a correction.
    const rows = [{ ...mine, amountPaise: rupees(25_00_000), effectiveFrom: inDays(20) }];
    const file = { rows, save: true, confirmUnusual: true };
    const stale = await send<Report>("imports/ex-showroom-prices", {
      ...file,
      reviewedWarnings: [first.body.detail],
    });
    expect(stale.body).toMatchObject({ saved: false, rows: [{ unusual: true }] });
    const reviewedWarnings = stale.body.rows.map((row) => row.problem);
    const kept = await send<Report>("imports/ex-showroom-prices", { ...file, reviewedWarnings });
    expect(kept.body.saved).toBe(true);
    const correction = { amountPaise: rupees(30_00_000), source: "List", reason: "Typo" };
    const corrected = await send(`ex-showroom-prices/${saved.body.id}/correct`, {
      ...correction,
      confirmUnusual: true,
      reviewedWarning: "something else",
    });
    expect(corrected.body.code).toBe("unusual_amount");
  });
});

describe("prices published at the same moment", () => {
  it("each is compared with the price really before it", async () => {
    // 14% below and 14% above today's price: fine alone, 33% apart from each other.
    const price = (amount: number, day: number) => ({
      variantId: "nexon-creative-plus",
      stateCode: "TG",
      amountPaise: rupees(amount),
      effectiveFrom: inDays(day),
      source: "Tata price list",
    });
    const [single, file] = await Promise.all([
      post("ex-showroom-prices", price(9_63_200, 20)),
      post<Report>("imports/ex-showroom-prices", { rows: [price(12_76_800, 21)], save: true }),
    ]);
    // Whoever is first is saved; the other is asked about, or refused as too early.
    expect([single.status === 201, file.body.saved].filter(Boolean)).toHaveLength(1);
  });

  it("finds the price before a wrong one however long the history is", async () => {
    const published = { variantId: "creta-sx-o", stateCode: "TG", source: "Hyundai list" };
    const wrong = await post("ex-showroom-prices", {
      ...published,
      amountPaise: rupees(25_00_000),
      effectiveFrom: inDays(3),
      confirmUnusual: true,
    });
    await api.pool.query(
      `INSERT INTO ex_showroom_prices
         (variant_id, state_code, amount_paise, valid_during, source, created_by, withdrawn_at,
          withdrawn_reason)
       SELECT 'creta-sx-o', 'TG', 100000000, daterange('2025-01-01', '2025-01-02'), 'old', 'x', now(),
              'Typo'
         FROM generate_series(1, 40)`,
    );
    // Close to the wrong price, far from the one before it (16.18 lakh).
    const refused = await post(`ex-showroom-prices/${wrong.body.id}/correct`, {
      amountPaise: rupees(24_00_000),
      source: "Hyundai list",
      reason: "Typo",
    });
    expect(refused.body.detail).toContain("16,18,000");
  });
});
