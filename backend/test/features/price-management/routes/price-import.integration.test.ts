import { beforeEach, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
/** A database for each test, so they pass alone and in any order. */
beforeEach(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Problem = { code: string; detail: string };
type Report = {
  saved: boolean;
  rows: { ok: boolean; problem: string | null; unusual: boolean; approval: string | null }[];
};
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const post = <T = Problem & { id: number }>(path: string, body: object = {}) =>
  api.call<T>("admin-token", "POST", `/v1/admin/${path}`, body);
const rupees = (amount: number) => amount * 100;

const IMPORT = "imports/ex-showroom-prices";
const SOURCE = { stateCode: "TG", source: "Kia price list" };

/** Two new cars, for a test of its own. */
async function newCars(model: string): Promise<[string, string]> {
  const car = { brand: "Kia", model, transmission: "manual", fuel: "petrol" };
  const rows = [
    { ...car, name: "A" },
    { ...car, name: "B" },
  ];
  expect((await post<Report>("imports/cars", { rows, save: true })).body.saved).toBe(true);
  return [`${model.toLowerCase()}-a`, `${model.toLowerCase()}-b`];
}
const row = (variantId: string, amount: number, day = 0) => ({
  ...SOURCE,
  variantId,
  amountPaise: rupees(amount),
  effectiveFrom: inDays(day),
});
const approvalsOf = (report: Report) => report.rows.map(({ approval }) => approval);
const pricesOf = async (variantId: string) =>
  (await api.pool.query("SELECT 1 FROM ex_showroom_prices WHERE variant_id = $1", [variantId]))
    .rowCount;

describe("imports", () => {
  it("asks about odd prices row by row, and saves them once each is approved", async () => {
    const [a, b] = await newCars("Sonet");
    const rows = [row(a, 9_50_000), row(b, 1_35_000)];
    const asked = await post<Report>(IMPORT, { rows, save: true });
    // Both are first prices, so both are asked about, as in the form.
    expect(asked.body).toMatchObject({
      saved: false,
      rows: [{ unusual: true }, { unusual: true }],
    });
    expect(await pricesOf(a)).toBe(0);

    // A yes to one row isn't a yes to the other, and the old "yes to everything" is nothing.
    const [first] = approvalsOf(asked.body);
    const half = await post<Report>(IMPORT, { rows, save: true, approvals: [first, null] });
    expect(half.body).toMatchObject({ saved: false, rows: [{ ok: true }, { unusual: true }] });
    expect(
      (await post<Report>(IMPORT, { rows, save: true, confirmUnusual: true })).body.saved,
    ).toBe(false);
    expect(await pricesOf(a)).toBe(0);

    const saved = await post<Report>(IMPORT, {
      rows,
      save: true,
      approvals: approvalsOf(asked.body),
    });
    expect(saved.body.saved).toBe(true);
  });

  it("a price published after the preview makes a row unusual: the whole file waits", async () => {
    const [a, b] = await newCars("Carens");
    const first = [row(a, 10_00_000), row(b, 10_00_000)];
    const start = await post<Report>(IMPORT, { rows: first, save: false });
    await post<Report>(IMPORT, { rows: first, save: true, approvals: approvalsOf(start.body) });

    // Only the first row is odd when the admin looks at the file.
    const rows = [row(a, 14_00_000, 10), row(b, 10_50_000, 10)];
    const preview = await post<Report>(IMPORT, { rows, save: false });
    expect(preview.body.rows.map((r) => r.unusual)).toEqual([true, false]);
    const approvals = approvalsOf(preview.body);

    // Meanwhile someone corrects the second car's price a long way down.
    const other = await api.call<{ id: number }>(
      "editor-token",
      "POST",
      "/v1/admin/ex-showroom-prices",
      { ...row(b, 8_60_000, 5) },
    );
    expect(other.status, JSON.stringify(other.body)).toBe(201);

    const blocked = await post<Report>(IMPORT, { rows, save: true, approvals });
    expect(blocked.body).toMatchObject({
      saved: false,
      rows: [{ ok: true }, { ok: false, unusual: true }],
    });
    expect(await pricesOf(a)).toBe(1);
    const saved = await post<Report>(IMPORT, {
      rows,
      save: true,
      approvals: [approvals[0], blocked.body.rows[1]?.approval],
    });
    expect(saved.body.saved).toBe(true);
  });

  it("an approval doesn't fit another amount, row or baseline", async () => {
    const [a] = await newCars("Syros");
    const rows = [row(a, 9_00_000)];
    const { body } = await post<Report>(IMPORT, { rows, save: false });
    const approvals = approvalsOf(body);
    const edited = [row(a, 90_00_000)];
    expect((await post<Report>(IMPORT, { rows: edited, save: true, approvals })).body.saved).toBe(
      false,
    );
    const moved = { rows: [row("creta-sx-o", 16_30_000, 3), ...rows], save: true };
    expect(
      (await post<Report>(IMPORT, { ...moved, approvals: [null, ...approvals] })).body.saved,
    ).toBe(false);
    expect(await pricesOf(a)).toBe(0);
  });

  it("two rows for one car: the second is compared with the first, and approvals still fit", async () => {
    const [a] = await newCars("Clavis");
    const rows = [row(a, 10_00_000), row(a, 15_00_000, 20)];
    const { body } = await post<Report>(IMPORT, { rows, save: false });
    expect(body.rows.map((r) => r.unusual)).toEqual([true, true]);
    // The first refusal hid the first price from the second row; ask again with it approved.
    const again = await post<Report>(IMPORT, {
      rows,
      save: true,
      approvals: [body.rows[0]?.approval, null],
    });
    expect(again.body.rows[1]?.problem).toContain("10,00,000");
    const approvals = [body.rows[0]?.approval, again.body.rows[1]?.approval];
    expect((await post<Report>(IMPORT, { rows, save: true, approvals })).body.saved).toBe(true);
  });

  it("two files at once can't both be saved on the same preview", async () => {
    const [a] = await newCars("Seltosx");
    const first = [row(a, 10_00_000)];
    const start = await post<Report>(IMPORT, { rows: first, save: false });
    await post<Report>(IMPORT, { rows: first, save: true, approvals: approvalsOf(start.body) });
    const files = [[row(a, 14_00_000, 4)], [row(a, 7_00_000, 6)]];
    const previews = await Promise.all(
      files.map((rows) => post<Report>(IMPORT, { rows, save: false })),
    );
    const saved = await Promise.all(
      files.map((rows, i) =>
        post<Report>(IMPORT, {
          rows,
          save: true,
          approvals: previews[i] && approvalsOf(previews[i].body),
        }),
      ),
    );
    expect(saved.filter(({ body }) => body.saved)).toHaveLength(1);
  });
});
