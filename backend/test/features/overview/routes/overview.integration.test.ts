import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Named = {
  total: number;
  items: { id: string | number; name?: string; showroomId?: string }[];
};
type Overview = Record<
  "oldQuotes" | "hiddenQuotes" | "showroomsWithoutQuote" | "carsWithoutPrice",
  Named
>;
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const admin = <T = Record<string, unknown>>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: object,
) => api.call<T>("admin-token", method, `/v1/admin${path}`, body);
const overview = async () => (await admin<Overview>("GET", "/overview")).body;

describe("admin home", () => {
  it("counts cars and showrooms that need something", async () => {
    const car = {
      brand: "Tata",
      model: "Safari",
      name: "Pure",
      fuel: "diesel",
      transmission: "manual",
    };
    const before = await overview();
    await admin("POST", "/variants", car);
    const after = await overview();
    expect(after.carsWithoutPrice.total).toBe(before.carsWithoutPrice.total + 1);
    expect(after.carsWithoutPrice.items.map((i) => i.id)).toContain("safari-pure");
  });
});
