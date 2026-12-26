import { beforeAll, describe, expect, it } from "vitest";
import { approvedDealer } from "../../../../src/testing/dealer-setup.js";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
let base: string;
beforeAll(async () => {
  api = await createIntegrationApp();
  const { branches } = await approvedDealer(api, "editor-token", ["deccan-auto"]);
  base = `/v1/dealer/branches/${branches[0] ?? ""}/inventory`;
  return api.close;
});
const count = (car: string, body: object, token = "editor-token") =>
  api.call(token, "PUT", `${base}/${car}`, body);

describe("a branch's stock", () => {
  it("is never negative, is for its brand only, and two counters don't overwrite each other", async () => {
    const thar = "thar-lx-4wd-at";
    expect((await count(thar, { available: -1, expectedVersion: 0 })).status).toBe(400);
    expect((await count("creta-sx-o", { available: 1, expectedVersion: 0 })).status).toBe(422);
    const first = { available: 2, waitingDays: null, expectedVersion: 0 };
    expect(await count(thar, first)).toMatchObject({ status: 200, body: { version: 1 } });
    expect(await count(thar, first)).toMatchObject({ status: 200, body: { version: 1 } }); // a retry

    const both = await Promise.all([
      count(thar, { available: 1, expectedVersion: 1 }),
      count(thar, { available: 5, expectedVersion: 1 }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await count(thar, first, "other-token")).status).toBe(404); // doesn't work there
  });

  it("asks for a recheck when the count is old", async () => {
    await api.pool.query("UPDATE inventory SET confirmed_at = now() - interval '8 days'");
    const { body } = await api.call<{ data: { stock: object | null }[] }>(
      "editor-token",
      "GET",
      base,
    );
    expect(body.data).toMatchObject([
      { variantId: "thar-lx-4wd-at", stock: { needsRecheck: true } },
    ]);
  });
});
