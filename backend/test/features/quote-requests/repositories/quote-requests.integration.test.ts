import { beforeAll, describe, expect, it } from "vitest";
import {
  approvedDealer,
  joinBranch,
  postOnce,
  quotation,
} from "../../../../src/testing/dealer-setup.js";
import { createIntegrationApp, inDays } from "../../../../src/testing/integration-app.js";

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
/** The first dealer has two branches, the second one; "support" is an agent at A only. */
let A: string, B: string, C: string, agent: string;
let dealerC: string;
beforeAll(async () => {
  api = await createIntegrationApp();
  const one = await approvedDealer(api, "editor-token", ["deccan-auto", "city-motors"]);
  const two = await approvedDealer(api, "other-token", ["metro-motors"]);
  [A = "", B = ""] = one.branches;
  [C = ""] = two.branches;
  dealerC = two.dealerId;
  agent = await joinBranch(api, "editor-token", A, { token: "support-token", role: "agent" });
  return api.close;
});

type Version = { version: number; payablePaise: number };
type Request = {
  id: string;
  state: string;
  branches: { id: string; showroomName: string; available: boolean; versions: Version[] }[];
};
type Thread = { id: string; state: string; versions: Version[] };
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const ask = async (branchIds: string[], key?: string, deadline = inHours(48)) =>
  postOnce<Request>(
    api,
    "user-token",
    "/v1/quote-requests",
    {
      ...{ variantId: "thar-lx-4wd-at", pincode: "500084", ownerType: "individual" },
      ...{ paymentMode: "cash", deadline, branchIds },
    },
    key,
  );
const threadOf = (request: Request, showroom: string) =>
  request.branches.find((b) => b.showroomName === showroom)?.id ?? "";
const answer = (token: string, thread: string, amount: number, version = 0, until = inDays(10)) =>
  api.call<Thread>(
    ...([token, "POST", `/v1/dealer/requests/${thread}/responses`] as const),
    quotation(amount, until, version),
  );
const contact = { buyerName: "Asha Rao", phone: "98490 12345", consent: true };
const LAKH = 1_00_000_00;

describe("asking showrooms", () => {
  it("lists those that can be asked, and refuses what the rules don't allow", async () => {
    await api.call("editor-token", "PUT", `/v1/dealer/branches/${A}/inventory/thar-lx-4wd-at`, {
      ...{ available: 3, expectedVersion: 0 },
    });
    const found = await api.call<{ data: { branchId: string; availability: object }[] }>(
      "user-token",
      "GET",
      "/v1/quote-requests/branches?variantId=thar-lx-4wd-at&pincode=500084",
    );
    expect(found.body.data.map((b) => b.branchId).sort()).toEqual([A, B, C].sort());
    expect(found.body.data.find((b) => b.branchId === A)?.availability).toMatchObject({
      kind: "in_stock",
    });
    expect(JSON.stringify(found.body)).not.toContain('"available":3');

    expect(await ask([A], undefined, inHours(1))).toMatchObject({
      status: 422,
      body: { code: "deadline_out_of_range" },
    });
    const nobody = "00000000-0000-4000-8000-000000000000";
    expect(await ask([nobody])).toMatchObject({ body: { code: "branch_not_eligible" } });
  });
});

describe("one request, two dealers", () => {
  let request: Request;
  let mine: string, theirs: string;

  it("asks once per key, and each dealer has a thread of its own", async () => {
    const deadline = inHours(48);
    const made = await ask([A, C], "request-key-1", deadline);
    expect(made.status).toBe(201);
    expect((await ask([A, C], "request-key-1", deadline)).body.id).toBe(made.body.id);
    request = made.body;
    [mine, theirs] = [threadOf(request, "Deccan Auto"), threadOf(request, "Metro Motors")];

    const seen = await api.call("editor-token", "GET", `/v1/dealer/requests/${mine}`);
    expect(seen.status).toBe(200);
    const text = JSON.stringify(seen.body);
    for (const secret of [request.id, theirs, "user_buyer", "Metro", C]) {
      expect(text).not.toContain(secret);
    }
    // The buyer's own id for it opens nothing on the dealers' side, nor does the other's thread.
    for (const id of [request.id, theirs]) {
      const path = `/v1/dealer/requests/${id}`;
      expect((await api.call("editor-token", "GET", path)).status).toBe(404);
    }
    expect((await answer("editor-token", theirs, 15 * LAKH)).status).toBe(404);
  });

  it("works out the total, keeps every version, and shows a dealer only its own price", async () => {
    const first = await answer("editor-token", mine, 15 * LAKH);
    expect(first.status).toBe(201);
    // 15,00,000 + 2,74,500 + 600 + 42,000 − 20,000; the exchange bonus has a condition.
    expect(first.body.versions[0]?.payablePaise).toBe(17_97_100_00);
    expect((await answer("editor-token", mine, 15 * LAKH)).status).toBe(200); // a retry
    expect((await answer("editor-token", mine, 14 * LAKH)).status).toBe(409); // stale
    expect((await answer("editor-token", mine, 14 * LAKH, 1)).status).toBe(201);
    expect((await answer("editor-token", mine, 13 * LAKH, 2, inDays(0))).status).toBe(422);
    expect((await answer("other-token", theirs, 14.5 * LAKH)).status).toBe(201);

    const rival = await api.call<Thread>("other-token", "GET", `/v1/dealer/requests/${theirs}`);
    const list = await api.call("other-token", "GET", `/v1/dealer/branches/${C}/requests`);
    for (const text of [rival.body, list.body].map((body) => JSON.stringify(body))) {
      expect(text).not.toContain("169710000"); // Deccan Auto's latest
      expect(text).not.toContain("Deccan");
    }
    const { body } = await api.call<Request>(
      ...(["user-token", "GET", `/v1/quote-requests/${request.id}`] as const),
    );
    const deccan = body.branches.find((b) => b.id === mine);
    expect(deccan?.versions.map((v) => v.version)).toEqual([2, 1]);
    expect(deccan?.versions[0]).toHaveProperty("audit.totals");
    expect((await api.call("other-token", "GET", `/v1/quote-requests/${request.id}`)).status).toBe(
      404,
    );
    await expect(api.pool.query("UPDATE response_versions SET payable_paise = 1")).rejects.toThrow(
      "never changed",
    );
  });

  it("is never public: the comparison and the showroom's page don't have it", async () => {
    const pages = await Promise.all(
      ["/v1/showrooms?variantId=thar-lx-4wd-at&pincode=500084", "/v1/showrooms/deccan-auto"].map(
        (url) => api.app.inject({ method: "GET", url }),
      ),
    );
    for (const page of pages) {
      expect(page.statusCode).toBe(200);
      expect(page.body).not.toContain("Year-end discount");
    }
  });

  it("an agent sees only what is assigned to them, at their branch only", async () => {
    const list = () =>
      api.call<{ data: { id: string }[] }>(
        ...(["support-token", "GET", `/v1/dealer/branches/${A}/requests`] as const),
      );
    const path = `/v1/dealer/requests/${mine}`;
    expect((await list()).body.data).toEqual([]);
    expect((await api.call("support-token", "GET", path)).status).toBe(404);
    expect((await answer("support-token", mine, 12 * LAKH, 2)).status).toBe(404);
    const assign = (membershipId: string | null) =>
      api.call("editor-token", "PUT", `${path}/assignee`, { membershipId });
    expect((await assign(agent)).status).toBe(204);
    expect((await list()).body.data.map((r) => r.id)).toEqual([mine]);
    expect(
      (await api.call("support-token", "PUT", `${path}/assignee`, { membershipId: null })).status,
    ).toBe(403);
    expect(
      (await api.call("support-token", "GET", `/v1/dealer/branches/${B}/requests`)).status,
    ).toBe(404);
    const stranger = "00000000-0000-4000-8000-000000000000";
    expect((await assign(stranger)).status).toBe(422);
  });

  it("choosing needs consent and the latest price, and happens once however often it is sent", async () => {
    const path = `/v1/quote-requests/${request.id}/select`;
    const select = (body: object, token = "user-token") =>
      api.call<{ enquiryId: string; code: string }>(token, "POST", path, {
        ...{ responseId: mine, version: 2, ...contact },
        ...body,
      });
    expect((await select({ consent: false })).status).toBe(400);
    expect((await select({}, "other-token")).status).toBe(404);
    expect((await select({ version: 1 })).body.code).toBe("stale_version");
    await api.outbox.idle();
    const events = async () =>
      (
        await api.pool.query<{ n: number }>(
          "SELECT count(*)::int AS n FROM outbox_events WHERE kind = 'enquiry.created'",
        )
      ).rows[0]?.n;

    // An enquiry of their own, elsewhere, under the key that a choice once used.
    const planted = await postOnce<{ id: string }>(
      api,
      "user-token",
      "/v1/enquiries",
      { showroomId: "city-motors", variantId: "thar-lx-4wd-at", ...contact },
      `quote-request-${request.id}`,
    );
    expect(planted.status).toBe(201);
    const internal = await postOnce(
      api,
      "user-token",
      "/v1/enquiries",
      { showroomId: "city-motors", variantId: "thar-lx-4wd-at", ...contact },
      `quote-request:${request.id}`,
    );
    expect(internal.status).toBe(400);
    await api.outbox.idle();
    const before = (await events()) ?? 0;

    const tries = await Promise.all([select({}), select({}), select({})]);
    expect(tries.map((t) => t.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(tries.map((t) => t.body.enquiryId)).size).toBe(1);
    expect((await select({ responseId: theirs, version: 1 })).body.code).toBe("already_chosen");
    expect(await events()).toBe(before + 1);

    const { rows } = await api.pool.query<{ showroom_id: string; consented: boolean }>(
      `SELECT e.showroom_id, e.consented_at IS NOT NULL AND q.consented_at IS NOT NULL AS consented
         FROM quote_requests q JOIN enquiries e ON e.id = q.enquiry_id AND e.user_id = q.user_id`,
    );
    expect(rows).toEqual([{ showroom_id: "deccan-auto", consented: true }]);

    const state = async (token: string, id: string) =>
      (await api.call<Thread>(token, "GET", `/v1/dealer/requests/${id}`)).body.state;
    expect([await state("editor-token", mine), await state("other-token", theirs)]).toEqual([
      ...["chosen", "not_chosen"],
    ]);
    expect((await answer("editor-token", mine, 12 * LAKH, 2)).status).toBe(409);
  });

  it("the chosen branch gets a lead; its number is shown on request, and logged", async () => {
    await api.outbox.idle();
    type Lead = { id: string; status: string; sale: string | null };
    const leads = await api.call<{ data: Lead[] }>(
      ...(["support-token", "GET", `/v1/dealer/branches/${A}/leads`] as const),
    );
    expect(leads.body.data).toMatchObject([{ buyerName: "Asha Rao", quoteRequestId: mine }]);
    expect(JSON.stringify(leads.body)).not.toContain("9849012345");
    const path = `/v1/dealer/leads/${leads.body.data[0]?.id ?? ""}`;
    expect((await api.call("other-token", "GET", path)).status).toBe(404);
    expect((await api.call("other-token", "POST", `${path}/contact`)).status).toBe(404);
    expect((await api.call("support-token", "POST", `${path}/contact`)).body).toEqual({
      phone: "+919849012345",
    });
    const { rows } = await api.pool.query(
      `SELECT created_by, created_at IS NOT NULL AS dated FROM admin_activity
        WHERE action = 'enquiry.contact_viewed'`,
    );
    expect(rows).toEqual([{ created_by: "user_support", dated: true }]);

    // The buyer answers a question that nobody asked yet: no.
    const purchase = `/v1/enquiries/${leads.body.data[0]?.id ?? ""}/purchase`;
    expect(await api.call("user-token", "POST", purchase, { bought: true })).toMatchObject({
      status: 409,
      body: { code: "sale_not_reported" },
    });
    await expect(
      api.pool.query("UPDATE enquiries SET purchase_answer = true, purchase_answered_at = now()"),
    ).rejects.toThrow("check constraint");

    // Sold, says the dealer. It counts once the buyer agrees.
    const sold = await api.call<Lead>("support-token", "POST", `${path}/progress`, {
      step: "sold",
    });
    expect(sold.body).toMatchObject({ status: "sent", sale: "reported" });
    const report = async () =>
      (
        await api.call<{ requests: object; leads: object; period: object }>(
          "editor-token",
          "GET",
          `/v1/dealer/branches/${A}/report?from=${inDays(-1)}&to=${inDays(0)}`,
        )
      ).body;
    expect(await report()).toMatchObject({
      period: { from: inDays(-1), to: inDays(0) },
      requests: { received: 1, answered: 1, chosen: 1 },
      leads: { received: 1, contacted: 1, saleReported: 1, purchased: 0 },
    });
    expect((await api.call("other-token", "POST", purchase, { bought: true })).status).toBe(404);
    expect((await api.call("user-token", "POST", purchase, { bought: true })).status).toBe(204);
    expect(await report()).toMatchObject({ leads: { purchased: 1 } });
  });

  it("branch B stays out of everything A's agent reads, and leaving A takes it all away", async () => {
    const urls = [`branches/${B}/leads`, `branches/${B}/leads/export`, `branches/${B}/requests`];
    for (const url of urls) {
      expect((await api.call("support-token", "GET", `/v1/dealer/${url}`)).status).toBe(404);
    }
    const csv = await api.app.inject({
      method: "GET",
      url: `/v1/dealer/branches/${A}/leads/export`,
      headers: { authorization: "Bearer editor-token" },
    });
    expect(csv.body).toContain("Asha Rao");
    expect(csv.body).not.toContain("9849012345");
    const off = `/v1/dealer/branches/${A}/team/${agent}`;
    expect((await api.call("editor-token", "DELETE", off)).status).toBe(204);
    for (const url of [`branches/${A}/leads`, `requests/${mine}`]) {
      expect((await api.call("support-token", "GET", `/v1/dealer/${url}`)).status).toBe(404);
    }
  });
});

describe("what can't be chosen", () => {
  it("a suspended dealer's price, or one that has run out", async () => {
    const made = (await ask([C, B])).body;
    const [metro, city] = [threadOf(made, "Metro Motors"), threadOf(made, "City Motors")];
    await answer("other-token", metro, 14 * LAKH);
    await answer("editor-token", city, 14 * LAKH);
    const select = async (responseId: string) =>
      (
        await api.call<{ code: string }>(
          "user-token",
          "POST",
          `/v1/quote-requests/${made.id}/select`,
          { responseId, version: 1, ...contact },
        )
      ).body.code;
    await api.call("admin-token", "POST", `/v1/admin/dealer-applications/${dealerC}/decision`, {
      ...{ decision: "suspended", version: 2, reason: "Papers ran out" },
    });
    expect(await select(metro)).toBe("showroom_unavailable");
    await api.pool.query("ALTER TABLE response_versions DISABLE TRIGGER response_versions_fixed");
    await api.pool.query(
      "UPDATE response_versions SET valid_until = CURRENT_DATE - 2 WHERE request_branch_id = $1",
      [city],
    );
    expect(await select(city)).toBe("quotation_expired");

    const cancel = `/v1/quote-requests/${made.id}/cancel`;
    expect((await api.call("user-token", "POST", cancel)).status).toBe(204);
    expect((await answer("editor-token", city, 13 * LAKH, 1)).status).toBe(409);
  });

  it("closing the account takes the buyer's requests away from the dealers too", async () => {
    expect((await api.call("user-token", "DELETE", "/v1/me")).status).toBe(200);
    const list = await api.call("editor-token", "GET", `/v1/dealer/branches/${A}/requests`);
    expect(list.body).toMatchObject({ data: [] });
  });
});

it("every message about it was delivered", async () => {
  await api.outbox.idle();
  const { rows } = await api.pool.query(
    "SELECT kind, last_error FROM outbox_events WHERE delivered_at IS NULL OR last_error IS NOT NULL",
  );
  expect(rows).toEqual([]);
});
