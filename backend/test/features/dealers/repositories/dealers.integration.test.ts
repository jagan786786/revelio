import { beforeAll, describe, expect, it } from "vitest";
import {
  application,
  CHECKED,
  approvedDealer,
  joinBranch,
  postOnce,
} from "../../../../src/testing/dealer-setup.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeAll(async () => {
  api = await createIntegrationApp();
  return api.close;
});

type Workspace = {
  dealership: { status: string; reason: string | null; branches: { status: string }[] } | null;
  workplaces: { branchId: string; role: string }[];
};
const workspace = async (token: string) =>
  (await api.call<Workspace>(token, "GET", "/v1/dealer")).body;
const decide = (path: string, body: object, token = "admin-token") =>
  api.call<{ code: string }>(token, "POST", `/v1/admin/${path}/decision`, body);

describe("verifying a dealer", () => {
  it("applies once, is rejected with a reason, and may apply again", async () => {
    const key = "application-key-1";
    const body = application("Hopeful Motors");
    const first = await postOnce<{ id: string }>(
      api,
      "user-token",
      "/v1/dealer-applications",
      body,
      key,
    );
    expect(first).toMatchObject({ status: 201, body: { status: "pending" } });
    const again = await postOnce(api, "user-token", "/v1/dealer-applications", body, key);
    expect(again).toMatchObject({ status: 200, body: { id: first.body.id } });
    const second = await postOnce(api, "user-token", "/v1/dealer-applications", body);
    expect(second).toMatchObject({ status: 409, body: { code: "already_applied" } });

    const { id } = first.body;
    // The papers are for those who check them.
    expect(JSON.stringify(await workspace("user-token"))).not.toContain("secret-papers");
    const listed = await api.call("admin-token", "GET", "/v1/admin/dealer-applications");
    expect(JSON.stringify(listed.body)).toContain("secret-papers");
    for (const token of ["user-token", "editor-token", "support-token"]) {
      const refused = await api.call(token, "GET", "/v1/admin/dealer-applications");
      expect(refused.status).toBe(403);
    }

    const path = `dealer-applications/${id}`;
    expect((await decide(path, { decision: "rejected", version: 1 })).status).toBe(400);
    const reject = { decision: "rejected", version: 1, reason: "The GSTIN is another firm's" };
    expect((await decide(path, reject)).status).toBe(204);
    expect(
      (await decide(path, { decision: "approved", version: 1, checked: CHECKED })).status,
    ).toBe(409);
    expect((await workspace("user-token")).dealership).toMatchObject({
      status: "rejected",
      reason: "The GSTIN is another firm's",
    });
    const { rows } = await api.pool.query<{ action: string }>(
      "SELECT action FROM admin_activity WHERE entity_type = 'dealer' AND entity_id = $1",
      [id],
    );
    expect(rows).toEqual([{ action: "dealer.rejected" }]);
    expect(await postOnce(api, "user-token", "/v1/dealer-applications", body)).toMatchObject({
      status: 201,
    });
  });

  it("a mistyped GSTIN is refused, and nobody is approved without saying how it was checked", async () => {
    const body = { ...application("Typo Motors"), gstin: "36ABCDE1234F1Z5" };
    const typo = await postOnce(api, "reviewer-token", "/v1/dealer-applications", body);
    expect(typo.status).toBe(400);
    const { id } = (
      await postOnce<{ id: string }>(
        ...([
          api,
          "reviewer-token",
          "/v1/dealer-applications",
          application("Good Motors"),
        ] as const),
      )
    ).body;
    const path = `dealer-applications/${id}`;
    for (const checked of [undefined, "ok"]) {
      expect((await decide(path, { decision: "approved", version: 1, checked })).status).toBe(400);
    }
    expect(
      (await decide(path, { decision: "approved", version: 1, checked: CHECKED })).status,
    ).toBe(204);
    const { rows } = await api.pool.query(
      `SELECT created_by, details FROM admin_activity
        WHERE action = 'dealer.approved' AND entity_id = $1`,
      [id],
    );
    expect(rows).toEqual([{ created_by: "user_admin", details: { checked: CHECKED } }]);
    // What was checked is ours; the dealer doesn't read it.
    expect(JSON.stringify(await workspace("reviewer-token"))).not.toContain(CHECKED);
  });

  it("nobody decides about their own", async () => {
    const mine = await postOnce<{ id: string }>(
      api,
      "admin-token",
      "/v1/dealer-applications",
      application("Admin Motors"),
    );
    const path = `dealer-applications/${mine.body.id}`;
    expect(
      await decide(path, { decision: "approved", version: 1, checked: CHECKED }),
    ).toMatchObject({
      status: 403,
      body: { code: "own_application" },
    });
  });

  it("a showroom has one dealer, and suspension stops everything at once", async () => {
    const { dealerId, branches } = await approvedDealer(api, "editor-token", ["deccan-auto"]);
    const branch = branches[0] ?? "";
    await approvedDealer(api, "other-token", ["city-motors"]);
    const taken = await api.call("other-token", "POST", "/v1/dealer/branches", {
      showroomId: "deccan-auto",
      evidenceRef: "agreement",
    });
    expect(taken).toMatchObject({ status: 409, body: { code: "showroom_taken" } });

    const stock = `/v1/dealer/branches/${branch}/inventory`;
    expect((await api.call("editor-token", "GET", stock)).status).toBe(200);
    const path = `dealer-applications/${dealerId}`;
    const suspend = { decision: "suspended", version: 2, reason: "Complaints from buyers" };
    expect((await decide(path, suspend)).status).toBe(204);
    expect((await api.call("editor-token", "GET", stock)).status).toBe(404);
    expect((await workspace("editor-token")).workplaces).toEqual([]);
    await api.outbox.idle();
    const told = await api.call("editor-token", "GET", "/v1/notifications");
    expect(JSON.stringify(told.body)).toContain("Complaints from buyers");

    expect(
      (await decide(path, { decision: "approved", version: 3, checked: CHECKED })).status,
    ).toBe(204);
    expect((await api.call("editor-token", "GET", stock)).status).toBe(200);
  });
});

describe("a branch's people", () => {
  it("a code works once, a manager can't invite, and leaving works in the same session", async () => {
    const mine = (await workspace("editor-token")).workplaces[0]?.branchId ?? "";
    const base = `/v1/dealer/branches/${mine}`;
    const manager = await joinBranch(api, "editor-token", mine, {
      token: "support-token",
      role: "manager",
    });
    const invitation = { name: "Someone Else", role: "agent" };
    expect(
      (await api.call("support-token", "POST", `${base}/invitations`, invitation)).status,
    ).toBe(403);
    const made = await api.call<{ code: string }>(
      ...(["editor-token", "POST", `${base}/invitations`, invitation] as const),
    );
    const { code } = made.body;
    const join = (token: string) => api.call(token, "POST", "/v1/dealer/memberships", { code });
    expect((await join("reviewer-token")).status).toBe(201);
    expect(await join("user-token")).toMatchObject({
      status: 404,
      body: { code: "invitation_not_valid" },
    });
    const { rows } = await api.pool.query("SELECT 1 FROM dealer_invitations WHERE code_hash = $1", [
      code,
    ]);
    expect(rows).toEqual([]); // only its hash is kept

    const report = `${base}/report?from=${inDays(-30)}&to=${inDays(0)}`;
    expect((await api.call("support-token", "GET", report)).status).toBe(200);
    expect((await api.call("reviewer-token", "GET", report)).status).toBe(403); // an agent
    const off = await api.call("editor-token", "DELETE", `${base}/team/${manager}`);
    expect(off.status).toBe(204);
    expect((await api.call("support-token", "GET", report)).status).toBe(404);
  });
});

it("a dealer who closes their account frees the showroom for another, who gets no old buyers", async () => {
  const old = (await workspace("other-token")).workplaces[0]?.branchId ?? "";
  const enquire = (key: string) =>
    postOnce<{ enquiry: { id: string } }>(
      api,
      "user-token",
      "/v1/enquiries",
      {
        ...{ showroomId: "city-motors", variantId: "thar-lx-4wd-at" },
        ...{ buyerName: "Asha Rao", phone: "9849012345", consent: true },
      },
      key,
    );
  const before = (await enquire("before-the-change")).body.enquiry.id;
  const leadsOf = (token: string, branch: string) =>
    api.call<{ data: { id: string }[] }>(token, "GET", `/v1/dealer/branches/${branch}/leads`);
  expect((await leadsOf("other-token", old)).body.data.map((lead) => lead.id)).toEqual([before]);
  const invitation = { name: "Never Came", role: "agent" };
  const invited = `/v1/dealer/branches/${old}/invitations`;
  expect((await api.call("other-token", "POST", invited, invitation)).status).toBe(201);

  expect((await api.call("other-token", "DELETE", "/v1/me")).status).toBe(200);
  const asked = await api.call<{ id: string }>("editor-token", "POST", "/v1/dealer/branches", {
    ...{ showroomId: "city-motors", evidenceRef: "agreement 13" },
  });
  expect(asked.status).toBe(201);
  const path = `dealer-branches/${asked.body.id}`;
  expect((await decide(path, { decision: "approved", version: 1, checked: CHECKED })).status).toBe(
    204,
  );

  const branch = asked.body.id;
  expect((await leadsOf("editor-token", branch)).body.data).toEqual([]);
  const one = `/v1/dealer/leads/${before}`;
  expect((await api.call("editor-token", "GET", one)).status).toBe(404);
  expect((await api.call("editor-token", "POST", `${one}/contact`)).status).toBe(404);
  const days = `from=${inDays(-1)}&to=${inDays(0)}`;
  const report = await api.call(
    "editor-token",
    "GET",
    `/v1/dealer/branches/${branch}/report?${days}`,
  );
  expect(report.body).toMatchObject({ leads: { received: 0 } });
  const after = (await enquire("after-the-change")).body.enquiry.id;
  expect((await leadsOf("editor-token", branch)).body.data.map((lead) => lead.id)).toEqual([after]);
  await expect(
    api.pool.query("UPDATE enquiries SET branch_id = $1 WHERE id = $2", [branch, before]),
  ).rejects.toThrow("never changed");

  const names = await api.pool.query(
    `SELECT 1 FROM dealer_invitations WHERE display_name = 'Never Came'
      UNION ALL SELECT 1 FROM dealer_branches WHERE id = $1 AND evidence_ref IS NOT NULL`,
    [old],
  );
  expect(names.rowCount).toBe(0);
  const { rows } = await api.pool.query(
    "SELECT business_name, gstin, contact_name, contact_phone, evidence_ref FROM dealers WHERE deleted_at IS NOT NULL",
  );
  expect(rows).toEqual([
    {
      business_name: null,
      gstin: null,
      contact_name: null,
      contact_phone: null,
      evidence_ref: null,
    },
  ]);
});

it("every message about it was delivered", async () => {
  await api.outbox.idle();
  const { rows } = await api.pool.query(
    "SELECT kind, last_error FROM outbox_events WHERE delivered_at IS NULL OR last_error IS NOT NULL",
  );
  expect(rows).toEqual([]);
});
