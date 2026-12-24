import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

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
describe("imports", () => {
  const cars = [
    { brand: "Kia", model: "Sonet", name: "HTK", fuel: "petrol", transmission: "manual" },
    { brand: "Kia", model: "Sonet", name: "HTX", fuel: "diesel", transmission: "automatic" },
  ];

  it("checks every row, and saves all of them or none", async () => {
    const wrong = [cars[0], { ...cars[1], fuel: "coal" }, cars[0]];
    const checked = await post<Report>("imports/cars", { rows: wrong, save: true });
    expect(checked.body.saved).toBe(false);
    expect(checked.body.rows.map((row) => row.ok)).toEqual([true, false, false]);
    expect(checked.body.rows[1]?.problem).toContain("fuel");
    expect(checked.body.rows[2]?.problem).toContain("already exists");

    const dryRun = await post<Report>("imports/cars", { rows: cars, save: false });
    expect(dryRun.body.rows.every((row) => row.ok)).toBe(true);
    // Nothing was kept by either, so the same rows can still be saved.
    expect((await post<Report>("imports/cars", { rows: cars, save: true })).body.saved).toBe(true);
  });

  it("saves pincodes and showrooms", async () => {
    const pincode = { pincode: "500003", rtoCode: "TG-09", locality: "Secunderabad" };
    const rows = [{ ...pincode, latitude: 17.44, longitude: 78.5 }];
    expect((await post<Report>("imports/pincodes", { rows, save: true })).body.saved).toBe(true);

    const showroom = { brand: "Kia", name: "Kia Central", address: "1 SP Road", area: "SP Road" };
    const showrooms = [
      { ...showroom, pincode: "500003", phone: "04023456789" },
      { ...showroom, name: "Nowhere Kia", pincode: "999999", phone: "04023456789" },
    ];
    const report = await post<Report>("imports/showrooms", { rows: showrooms, save: true });
    expect(report.body.rows.map((row) => row.ok)).toEqual([true, false]);
    const saved = await post<Report>("imports/showrooms", { rows: [showrooms[0]], save: true });
    expect(saved.body.saved).toBe(true);
  });
});
