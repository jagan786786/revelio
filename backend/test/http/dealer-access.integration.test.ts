import { beforeAll, describe, expect, it } from "vitest";
import { approvedDealer } from "../../src/testing/dealer-setup.js";
import { createIntegrationApp, inDays } from "../../src/testing/integration-app.js";
import { bearer } from "../../src/testing/test-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
let branch: string;
beforeAll(async () => {
  api = await createIntegrationApp();
  [branch = ""] = (await approvedDealer(api, "editor-token", ["deccan-auto"])).branches;
  return api.close;
});

const ID = "00000000-0000-4000-8000-000000000000";
const period = `from=${inDays(-1)}&to=${inDays(0)}`;
/** Every address of the dealers' side. A role in Clerk opens none of them, not even admin. */
const DEALER_SIDE = [
  ["GET", "team"],
  ["DELETE", `team/${ID}`],
  ["POST", "invitations", { name: "Some One", role: "agent" }],
  ["DELETE", `invitations/${ID}`],
  ["GET", `report?${period}`],
  ["GET", "inventory"],
  ["PUT", "inventory/thar-lx-4wd-at", { available: 1, expectedVersion: 0 }],
  ["GET", "requests"],
  ["GET", "leads"],
  ["GET", "leads/export"],
  ["GET", "demo-cars"],
  ["POST", "demo-cars", { variantId: "thar-lx-4wd-at", label: "Red Thar" }],
  ["DELETE", `demo-cars/${ID}`],
  ["POST", "slots", { demoCarId: ID, startsAt: [`${inDays(2)}T10:00:00Z`], minutes: 30 }],
  ["DELETE", `slots/${ID}`],
  ["GET", `appointments?${period}`],
] as const;

describe("a dealer's branch", () => {
  it.each(DEALER_SIDE)("%s …/%s is closed to everyone who doesn't work there", async (...route) => {
    const [method, path, body] = route;
    const url = `/v1/dealer/branches/${branch}/${path}`;
    expect((await api.app.inject({ method, url })).statusCode).toBe(401);
    for (const token of ["user-token", "support-token", "admin-token"]) {
      expect(await api.call(token, method, url, body)).toMatchObject({
        status: 404,
        body: { code: "branch_not_found" },
      });
    }
    const headers = bearer("editor-token");
    const owner = await api.app.inject({ method, url, headers, ...(body && { payload: body }) });
    expect(owner.body).not.toContain("branch_not_found");
  });

  it.each(["requests", "leads", "test-drives"])(
    "nothing in %s is found by guessing",
    async (kind) => {
      const one = `/v1/dealer/${kind}/${ID}`;
      const assign = await api.call("editor-token", "PUT", `${one}/assignee`, {
        membershipId: null,
      });
      expect(assign.status).toBe(404);
      if (kind !== "requests") {
        expect((await api.call("editor-token", "POST", `${one}/contact`)).status).toBe(404);
      }
    },
  );
});
