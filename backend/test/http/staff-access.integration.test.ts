import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp } from "../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

const RULES = "/v1/admin/tax-rules";

describe("staff roles", () => {
  it("give each person only their part", async () => {
    const allowed = async (token: string) => {
      const paths = {
        overview: "/v1/admin/overview",
        prices: "/v1/admin/ex-showroom-prices",
        catalogue: "/v1/admin/showrooms",
        enquiries: "/v1/admin/enquiries",
        rules: RULES,
        activity: "/v1/admin/activity",
      };
      const open: string[] = [];
      for (const [name, path] of Object.entries(paths)) {
        if ((await api.call(token, "GET", path)).status === 200) open.push(name);
      }
      return open;
    };
    expect(await allowed("editor-token")).toEqual(["overview", "prices", "catalogue"]);
    expect(await allowed("support-token")).toEqual(["overview", "enquiries"]);
    expect(await allowed("user-token")).toEqual([]);
    expect(await allowed("admin-token")).toHaveLength(6);
    expect((await api.call("editor-token", "GET", "/v1/admin/team")).status).toBe(403);
    expect((await api.call("admin-token", "GET", "/v1/admin/team")).status).toBe(503); // no Clerk here
  });
});
