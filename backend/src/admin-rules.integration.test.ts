/** Tax rules and insurance ranges: preview, replace, undo. And what each staff role may do. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "./testing/integration-app.js";

type Rule = {
  id: number;
  component: string;
  charge: { rateBps?: number; amountPaise?: number };
  conditions: { ownerType: string | null; fuels: string[] | null; priceMaxPaise: number | null };
  validFrom: string;
  validUntil: string | null;
  replaced: boolean;
};
type Listed = {
  rules: Rule[];
  insurance: { id: number; lowBps: number; validUntil: string | null }[];
};
type Preview = {
  changes: { variant: { id: string }; beforePaise: number; afterPaise: number }[];
  unchanged: number;
};

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
});
afterAll(() => api.close());

const RULES = "/v1/admin/tax-rules";
const post = (path: string, body: object = {}) =>
  api.call<{ id: number; code: string; reopenedId: number }>("admin-token", "POST", path, body);
const list = async () => (await api.call<Listed>("admin-token", "GET", RULES)).body;
const line = async (component: string, asOf: string) => {
  const path = `/v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084&asOf=${asOf}`;
  const { body } = await api.call<{
    fixed: { lines: { component: string; amountPaise: number }[] };
  }>("user-token", "GET", path);
  return body.fixed.lines.find((entry) => entry.component === component)?.amountPaise;
};

describe("tax rules", () => {
  it("previews with the real engine, replaces from a date, and undoes", async () => {
    const rule = (await list()).rules.find(
      (r) => r.component === "registration" && r.conditions.fuels === null,
    );
    const path = `${RULES}/${rule?.id ?? 0}`;
    const before = (await line("registration", inDays(5))) ?? 0;
    const change = { charge: { amountPaise: before + 40_000 }, effectiveFrom: inDays(3) };

    const preview = await api.call<Preview>("admin-token", "POST", `${path}/preview`, change);
    const thar = preview.body.changes.find((c) => c.variant.id === "thar-lx-4wd-at");
    expect((thar?.afterPaise ?? 0) - (thar?.beforePaise ?? 0)).toBe(40_000);
    expect(await line("registration", inDays(5))).toBe(before); // nothing saved

    const body = { ...change, sourceReference: "G.O. 12, Transport Dept" };
    const saved = await post(`${path}/replace`, body);
    expect(saved.status, JSON.stringify(saved.body)).toBe(201);
    expect(await line("registration", inDays(2))).toBe(before);
    expect(await line("registration", inDays(3))).toBe(before + 40_000);
    expect((await post(`${path}/replace`, body)).body.code).toBe("rule_version_conflict");

    const undone = await post(`${RULES}/${saved.body.id}/undo`);
    expect(undone.body.reopenedId).toBe(rule?.id);
    expect(await line("registration", inDays(5))).toBe(before);
    expect((await post(`${path}/undo`)).status).toBe(409); // the original stays
  });

  it("extends a rule that is about to end, and undoing puts the old end back", async () => {
    await api.pool.query(
      `UPDATE tax_rules SET valid_during = daterange(lower(valid_during), $1::date)
        WHERE component = 'road_tax' AND fuels = '{electric}'`,
      [inDays(30)],
    );
    const waiver = () =>
      list().then(({ rules }) =>
        rules.filter((r) => r.component === "road_tax" && r.conditions.fuels?.includes("electric")),
      );
    const [ending] = await waiver();
    const saved = await post(`${RULES}/${ending?.id ?? 0}/replace`, {
      charge: ending?.charge,
      effectiveFrom: inDays(1),
      effectiveUntil: null,
      sourceReference: "EV policy extended",
    });
    expect(saved.status, JSON.stringify(saved.body)).toBe(201);
    expect((await waiver()).map((r) => r.validUntil)).toEqual([inDays(1), null]);
    await post(`${RULES}/${saved.body.id}/undo`);
    expect((await waiver()).map((r) => r.validUntil)).toEqual([ending?.validUntil]);
  });

  it("lets one of two simultaneous replacements win", async () => {
    const rule = (await list()).rules.find((r) => r.component === "hsrp" && !r.replaced);
    const body = {
      charge: { amountPaise: 120_000 },
      effectiveFrom: inDays(4),
      sourceReference: "Notification 7",
    };
    const path = `${RULES}/${rule?.id ?? 0}/replace`;
    const both = await Promise.all([post(path, body), post(path, body)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it("refuses a rate and an amount together", async () => {
    const rule = (await list()).rules[0];
    const body = {
      charge: { rateBps: 100, amountPaise: 100 },
      effectiveFrom: inDays(1),
      sourceReference: "Both",
    };
    expect((await post(`${RULES}/${rule?.id ?? 0}/replace`, body)).status).toBe(400);
  });
});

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
