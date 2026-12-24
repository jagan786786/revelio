import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

type Listed = {
  insurance: { id: number; lowBps: number; validUntil: string | null }[];
};

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const RULES = "/v1/admin/tax-rules";
const post = (path: string, body: object = {}) =>
  api.call<{ id: number; code: string; reopenedId: number }>("admin-token", "POST", path, body);
const list = async () => (await api.call<Listed>("admin-token", "GET", RULES)).body;

describe("insurance range", () => {
  it("replaces from a date and undoes", async () => {
    const [before] = (await list()).insurance;
    const band = {
      stateCode: "TG",
      lowBps: 260,
      highBps: 310,
      effectiveFrom: inDays(2),
      source: "Four insurers, Dec 2026",
    };
    const saved = await post("/v1/admin/insurance-bands", band);
    expect(saved.status).toBe(201);
    expect((await list()).insurance.map((b) => b.lowBps)).toEqual([before?.lowBps, 260]);
    await post(`/v1/admin/insurance-bands/${saved.body.id}/undo`);
    expect((await list()).insurance).toEqual([before]);
    expect((await post(`/v1/admin/insurance-bands/${before?.id ?? 0}/undo`)).status).toBe(409);
  });
});
