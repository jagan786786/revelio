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

describe("imports", () => {
  const cars = [
    { brand: "Kia", model: "Sonet", name: "HTK", fuel: "petrol", transmission: "manual" },
    { brand: "Kia", model: "Sonet", name: "HTX", fuel: "diesel", transmission: "automatic" },
  ];

  it("asks about odd prices, and saves them once confirmed", async () => {
    await post("imports/cars", { rows: cars, save: true });
    const row = { stateCode: "TG", effectiveFrom: inDays(0), source: "Kia price list" };
    const rows = [
      { ...row, variantId: "sonet-htk", amountPaise: rupees(9_50_000) },
      { ...row, variantId: "sonet-htx", amountPaise: rupees(1_35_000) },
    ];
    const asked = await post<Report>("imports/ex-showroom-prices", { rows, save: true });
    expect(asked.body.saved).toBe(false);
    // Both are first prices, so both are asked about, as in the form.
    expect(asked.body.rows.map((r) => r.unusual)).toEqual([true, true]);
    const { rowCount } = await api.pool.query(
      `SELECT 1 FROM ex_showroom_prices WHERE variant_id LIKE 'sonet%'`,
    );
    expect(rowCount).toBe(0);
    const confirmed = { rows, save: true, confirmUnusual: true };
    const saved = await post<Report>("imports/ex-showroom-prices", confirmed);
    expect(saved.body.saved).toBe(true);
  });
});
