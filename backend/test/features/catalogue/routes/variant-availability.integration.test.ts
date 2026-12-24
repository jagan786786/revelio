import { beforeAll, describe, expect, it } from "vitest";
import { bearer } from "../../../../src/testing/test-app.js";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let database: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  database = await createIntegrationApp();
  return database.close;
});

const as = (token: string, method: "GET" | "POST" | "PUT" | "PATCH", path: string, body?: object) =>
  database.app.inject({
    method,
    url: path,
    headers: bearer(token),
    ...(body === undefined ? {} : { payload: body }),
  });

describe("catalogue", () => {
  const car = { model: "Tharr", name: "Base", fuel: "petrol", transmission: "manual" };
  const names = async () => {
    const { rows } = await database.pool.query<{ name: string }>(
      "SELECT name FROM brands UNION ALL SELECT name FROM models ORDER BY name",
    );
    return rows.map((row) => row.name);
  };

  it("a refused save leaves no brand or model behind", async () => {
    const before = await names();
    const duplicate = await as("admin-token", "POST", "/v1/admin/variants", {
      ...car,
      id: "thar-lx-4wd-at",
      brand: "Mahindraa",
    });
    const missing = await as("admin-token", "PUT", "/v1/admin/showrooms/no-such-showroom", {
      brand: "Hyundaii",
      name: "Test Motors",
      address: "Plot 1, Main Road",
      area: "Kondapur",
      pincode: "500084",
      phone: "+914023456789",
    });
    expect([duplicate.statusCode, missing.statusCode]).toEqual([409, 404]);
    expect(await names()).toEqual(before);
  });

  it("a new car is listed and found at once, even if someone looked for it just before", async () => {
    const price = "/v1/fair-price?variantId=scorpio-n-z8&pincode=500084";
    const code = async () => (await as("user-token", "GET", price)).json<{ code: string }>().code;
    await as("user-token", "GET", "/v1/variants");
    expect(await code()).toBe("variant_not_found");

    const added = await as("admin-token", "POST", "/v1/admin/variants", {
      ...car,
      id: "scorpio-n-z8",
      brand: "Mahindra",
      model: "Scorpio N",
      name: "Z8",
    });
    expect(added.statusCode).toBe(201);

    const list = await as("user-token", "GET", "/v1/variants");
    expect(list.body).toContain("scorpio-n-z8");
    expect(list.headers["cache-control"]).toBe("no-store");
    expect(await code()).not.toBe("variant_not_found"); // known now; it only has no price yet
  });
});
