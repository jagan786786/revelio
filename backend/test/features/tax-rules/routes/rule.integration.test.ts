import { beforeAll, describe, expect, it } from "vitest";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

type Rule = {
  id: number;
  component: string;
  charge: { rateBps?: number; amountPaise?: number };
  conditions: { ownerType: string | null; fuels: string[] | null; priceMaxPaise: number | null };
  validFrom: string;
  validUntil: string | null;
  replaced: boolean;
  issuingAuthority: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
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
  return api.close;
});

const RULES = "/v1/admin/tax-rules";
const issuingAuthority = "Transport Department, Government of Telangana";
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

    const body = { ...change, issuingAuthority, sourceReference: "G.O. 12, Transport Dept" };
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
      issuingAuthority,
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
      issuingAuthority,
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
      issuingAuthority,
      sourceReference: "Both",
    };
    expect((await post(`${RULES}/${rule?.id ?? 0}/replace`, body)).status).toBe(400);
  });

  it("records who compared a rule with the order, once with its new version again", async () => {
    const cess = async () => (await list()).rules.find((r) => r.component === "road_safety_cess");
    // As a rule from before anyone looked for the original.
    await api.pool.query(
      "UPDATE tax_rules SET issuing_authority = NULL WHERE component = 'road_safety_cess'",
    );
    const rule = await cess();
    expect(rule).toMatchObject({ issuingAuthority: null, reviewedBy: null, reviewedAt: null });
    expect((await post(`${RULES}/${rule?.id ?? 0}/review`)).status).toBe(400);
    expect((await post(`${RULES}/${rule?.id ?? 0}/review`, { issuingAuthority })).status).toBe(200);
    expect(await cess()).toMatchObject({ issuingAuthority, reviewedBy: "user_admin" });

    const body = { charge: { amountPaise: 6_000_00 }, effectiveFrom: inDays(2), issuingAuthority };
    const next = await post(`${RULES}/${rule?.id ?? 0}/replace`, {
      ...body,
      sourceReference: "Act 9",
    });
    const { rules } = await list();
    expect(rules.find((r) => r.id === next.body.id)).toMatchObject({ reviewedBy: null });
    expect(rules.find((r) => r.id === rule?.id)).toMatchObject({ reviewedBy: "user_admin" });
  });

  it("won't end a rule that cars on sale still need", async () => {
    const rule = (await list()).rules.find(
      (r) => r.component === "registration" && r.conditions.fuels === null && !r.replaced,
    );
    const ends = {
      charge: rule?.charge,
      effectiveFrom: inDays(1),
      effectiveUntil: inDays(20),
      issuingAuthority,
      sourceReference: "Ends without a successor",
    };
    const refused = await post(`${RULES}/${rule?.id ?? 0}/replace`, ends);
    expect(refused.body.code).toBe("rule_gap");
    expect(JSON.stringify(refused.body)).toContain("registration");
    expect((await list()).rules.find((r) => r.id === rule?.id)?.validUntil).toBe(rule?.validUntil);
  });
});
