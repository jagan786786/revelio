/**
 * Nobody reaches what is somebody else's, even with its real id. Everything here exists and belongs to
 * a buyer ("user-token") or to a dealer ("editor-token"); another buyer, another dealer and the staff
 * ask for it by its address. A route with an id in it that is missing here fails the last test.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { approvedDealer, postOnce, quotation } from "../../src/testing/dealer-setup.js";
import { createIntegrationApp, inDays } from "../../src/testing/integration-app.js";

const CAR = "thar-lx-4wd-at";
const contact = { buyerName: "Asha Rao", phone: "9849012345", consent: true };
const SECRETS = ["Asha", "9849012345", "INV-OF-ASHA"];

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
/** Ids of what was made, by the name of the parameter in the address. */
let ids: Record<string, string>;
let otherQuoteId: string;
const created = <T extends { status: number; body: unknown }>(reply: T): T["body"] => {
  if (reply.status !== 201)
    throw new Error(`${String(reply.status)}: ${JSON.stringify(reply.body)}`);
  return reply.body;
};

beforeAll(async () => {
  api = await createIntegrationApp();
  const dealer = await approvedDealer(api, "editor-token", ["deccan-auto"]);
  await approvedDealer(api, "other-token", ["city-motors"]);
  const branchId = dealer.branches[0] ?? "";
  const buyer = async (path: string, body: object) =>
    created(await postOnce<{ id: string }>(api, "user-token", path, body)).id;

  const purchase = { variantId: CAR, pincode: "500084", ownerType: "individual" };
  const quoteId = await buyer("/v1/saved-quotes", {
    ...{ ...purchase, name: "Asha's offer", quotedOn: inDays(-20), paymentMode: "cash" },
    lines: [{ code: "ex_showroom", amountPaise: 15_25_000_00 }],
  });
  const reportId = await buyer("/v1/purchase-reports", {
    quote: { type: "saved_quote", quoteId, version: 1 },
    ...{ showroomId: "deccan-auto", discounts: [], consent: true, evidenceRef: "INV-OF-ASHA" },
    lines: [{ code: "ex_showroom", amountPaise: 15_25_000_00 }],
    ...{ boughtOn: inDays(-1), bookedOn: null, deliveredOn: null },
  });
  const asked = { ...contact, showroomId: "deccan-auto", variantId: CAR };
  const sent = await postOnce<{ enquiry: { id: string } }>(
    api,
    "user-token",
    "/v1/enquiries",
    asked,
  );
  const enquiryId = created(sent).enquiry.id;
  const requestId = await buyer("/v1/quote-requests", {
    ...{ ...purchase, paymentMode: "cash", branchIds: [branchId] },
    deadline: new Date(Date.now() + 2 * 86_400_000).toISOString(),
  });
  // To a dealer a request is known by its branch's part of it.
  const part = await api.pool.query<{ id: string }>("SELECT id FROM request_branches");
  const partId = part.rows[0]?.id ?? "";
  const priced = `/v1/dealer/requests/${partId}/responses`;
  created(await api.call("editor-token", "POST", priced, quotation(15_25_000_00, inDays(5))));
  // The other buyer has a quote of their own.
  const theirs = await postOnce<{ id: string }>(api, "other-token", "/v1/saved-quotes", {
    ...{ ...purchase, name: "Another", quotedOn: inDays(-20), paymentMode: "cash" },
    lines: [{ code: "ex_showroom", amountPaise: 15_00_000_00 }],
  });
  otherQuoteId = created(theirs).id;
  const cars = `/v1/dealer/branches/${branchId}/demo-cars`;
  const demoCarId = created(
    await api.call<{ id: string }>("editor-token", "POST", cars, { variantId: CAR, label: "Red" }),
  ).id;
  const startsAt = [`${inDays(2)}T10:00:00+05:30`, `${inDays(2)}T12:00:00+05:30`];
  const slots = `/v1/dealer/branches/${branchId}/slots`;
  await api.call("editor-token", "POST", slots, { demoCarId, startsAt, minutes: 45 });
  const times = await api.pool.query<{ id: string }>(
    "SELECT id FROM test_drive_slots ORDER BY starts_at",
  );
  const slotId = times.rows[0]?.id ?? "";
  const testDriveId = await buyer("/v1/test-drives", { slotId, ...contact });
  await api.call("user-token", "PUT", `/v1/wishlist/${CAR}`, {});
  ids = {
    ...{ quoteId, reportId, enquiryId, requestId, partId, branchId, demoCarId },
    slotId,
    testDriveId,
  };
  // Real rows, every one: an empty id would be "not found" for its owner as well.
  for (const [name, id] of Object.entries(ids)) expect(id, name).toMatch(/^[0-9a-f-]{36}$/);
  return api.close;
});

type Call = readonly [
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: object,
];
/** Everything of a buyer that has an id. */
const BUYERS: readonly Call[] = [
  ["POST", "/v1/enquiries/:enquiryId/purchase", { bought: true }],
  ["GET", "/v1/saved-quotes/:quoteId"],
  [
    ...(["POST", "/v1/saved-quotes/:quoteId/versions"] as const),
    {
      ...{ expectedVersion: 1, name: "Mine now", quotedOn: inDays(-3), paymentMode: "cash" },
      ...{ variantId: CAR, pincode: "500084", ownerType: "individual" },
      lines: [{ code: "ex_showroom", amountPaise: 1_00 }],
    },
  ],
  ["DELETE", "/v1/saved-quotes/:quoteId"],
  ["POST", "/v1/purchase-reports/:reportId/withdraw"],
  ["GET", "/v1/quote-requests/:requestId"],
  ["POST", "/v1/quote-requests/:requestId/cancel"],
  [
    "POST",
    "/v1/quote-requests/:requestId/select",
    { responseId: ":partId", version: 1, ...contact },
  ],
  ["GET", "/v1/test-drives/:testDriveId/slots"],
  ["PATCH", "/v1/test-drives/:testDriveId", { action: "cancel", version: 1 }],
];
/** Everything of a dealer that has an id; whole branches are in dealer-access.integration.test.ts. */
const DEALERS: readonly Call[] = [
  ["GET", "/v1/dealer/requests/:requestId"],
  ["POST", "/v1/dealer/requests/:requestId/responses", quotation(1_00_000_00, inDays(5))],
  ["PUT", "/v1/dealer/requests/:requestId/assignee", { membershipId: null }],
  ["GET", "/v1/dealer/leads/:enquiryId"],
  ["POST", "/v1/dealer/leads/:enquiryId/contact"],
  ["POST", "/v1/dealer/leads/:enquiryId/progress", { step: "contacted" }],
  ["PUT", "/v1/dealer/leads/:enquiryId/assignee", { membershipId: null }],
  [
    "PATCH",
    "/v1/dealer/test-drives/:testDriveId",
    { action: "cancel", version: 1, reason: "No car" },
  ],
  ["POST", "/v1/dealer/test-drives/:testDriveId/contact"],
  ["PUT", "/v1/dealer/test-drives/:testDriveId/assignee", { membershipId: null }],
];
const named = (calls: readonly Call[]) =>
  calls.map((call) => ({ name: `${call[0]} ${call[1]}`, call }));
const at = (path: string) =>
  path
    .replace("dealer/requests/:requestId", "dealer/requests/:partId")
    .replace(/:(\w+)/g, (_, name: string) => ids[name] ?? "missing");

/** The body may name an id too. */
const ask = (token: string, [method, path, body]: Call) =>
  api.call(
    ...([token, method, at(path)] as const),
    body && (JSON.parse(JSON.stringify(body).replace(":partId", ids["partId"] ?? "")) as object),
  );

/** Everything that could have changed, to see that nothing did. */
const everything = async () => {
  const tables = ["enquiries", "saved_quotes", "saved_quote_versions", "purchase_reports"];
  tables.push("quote_requests", "request_branches", "response_versions", "test_drives");
  const rows: unknown[] = [];
  for (const table of tables) {
    // eslint-disable-next-line no-restricted-syntax -- the names above; a table can't be $1
    rows.push((await api.pool.query(`SELECT * FROM ${table} ORDER BY 1`)).rows);
  }
  return rows;
};
const refuses = async (token: string, [method, path, body]: Call) => {
  const before = await everything();
  const reply = await ask(token, [method, path, body]);
  // Not 403: that would say that it exists. Not 400 either: then the test would prove nothing.
  expect(reply.status, `${method} ${path} as ${token}: ${JSON.stringify(reply.body)}`).toBe(404);
  for (const secret of SECRETS) expect(JSON.stringify(reply.body)).not.toContain(secret);
  expect(await everything()).toEqual(before);
};

describe("a buyer's things", () => {
  it.each(named(BUYERS))(
    "$name is closed to another buyer, to dealers and to staff",
    async ({ call }) => {
      const [method, path] = call;
      if (method === "GET")
        expect((await api.call("user-token", method, at(path))).status).toBe(200);
      for (const token of ["other-token", "editor-token", "admin-token"]) {
        await refuses(token, call);
      }
    },
  );

  it("can't be used through a list of ids or a new report either", async () => {
    const both = { quoteId: ids["quoteId"], version: 1 };
    const compare = await api.call("other-token", "POST", "/v1/quote-comparisons", {
      quotes: [both, { quoteId: otherQuoteId, version: 1 }],
    });
    expect(compare.status).toBe(404);
    const claim = await postOnce(api, "other-token", "/v1/purchase-reports", {
      quote: { type: "saved_quote", ...both },
      ...{ showroomId: "deccan-auto", discounts: [], consent: true, evidenceRef: "mine" },
      lines: [{ code: "ex_showroom", amountPaise: 1_00 }],
      ...{ boughtOn: inDays(-1), bookedOn: null, deliveredOn: null },
    });
    expect(claim.status).toBe(404);
  });

  it.each([
    ...["/v1/enquiries", "/v1/saved-quotes", "/v1/purchase-reports", "/v1/quote-requests"],
    ...["/v1/test-drives", "/v1/price-reports", "/v1/wishlist", "/v1/price-checks", "/v1/me/data"],
  ])("%s shows each person only their own", async (path) => {
    const all = Object.values(ids);
    for (const token of ["other-token", "admin-token"]) {
      const { status, body } = await api.call(token, "GET", path);
      expect(status).toBe(200);
      const text = JSON.stringify(body);
      for (const secret of [...SECRETS, ...all]) expect(text).not.toContain(secret);
    }
  });
});

describe("a dealer's work", () => {
  it.each(named(DEALERS))(
    "$name is closed to another dealer, the buyer and staff",
    async ({ call }) => {
      const [method, path] = call;
      if (method === "GET") {
        expect((await api.call("editor-token", method, at(path))).status).toBe(200);
      }
      for (const token of ["other-token", "user-token", "admin-token"]) {
        await refuses(token, call);
      }
    },
  );
});

/** Used before it is cancelled, changed before it is deleted. */
const rank = ([method, path, body]: Call) =>
  method === "DELETE"
    ? 2
    : path.endsWith("/cancel") || JSON.stringify(body ?? "").includes("cancel")
      ? 1
      : 0;
const inOrder = (calls: readonly Call[]) => [...calls].sort((a, b) => rank(a) - rank(b));

/** Last, because it changes things. Without it, a 404 above could come from a wrong body or id. */
it("the very same requests work for whoever it belongs to", async () => {
  const owners: (readonly [string, Call])[] = [
    ...inOrder(DEALERS).map((call) => ["editor-token", call] as const),
  ];
  owners.push(...inOrder(BUYERS).map((call) => ["user-token", call] as const));
  const replies: string[] = [];
  for (const [token, call] of owners) {
    const { status } = await ask(token, call);
    // 409: too late for it by now, which only its owner is told.
    if (!(status < 300 || status === 409)) replies.push(`${call[0]} ${call[1]}: ${String(status)}`);
  }
  expect(replies).toEqual([]);
});
it("every address with an id is tried here or in dealer-access.integration.test.ts", async () => {
  const listed = await readFile(join(import.meta.dirname, "../../src/routes.ts"), "utf8");
  const routes = [...listed.matchAll(/^ \*\s+(GET|POST|PUT|PATCH|DELETE)\s+(\/v1\/\S*:\w+\S*)/gm)]
    .map(([, method = "", path = ""]) => `${method} ${path}`)
    .filter((route) => !/ \/v1\/(admin|dealer\/branches)\//.test(route));
  const forEveryone = [
    "GET /v1/showrooms/:showroomId",
    ...[
      "GET /v1/showroom-offers/:offerId",
      "GET /v1/places/:pincode",
      "GET /v1/car-photos/:photoId",
      "GET /v1/variants/:variantId/photos",
      "GET /v1/showrooms/:showroomId/prices",
    ],
  ];
  // By car: each person has their own list, and the list is checked above.
  const byCar = ["GET", "PUT", "DELETE"].map((method) => `${method} /v1/wishlist/:variantId`);
  const tried = [...BUYERS, ...DEALERS].map(([method, path]) => `${method} ${path}`);
  expect(routes.sort()).toEqual([...tried, ...forEveryone, ...byCar].sort());
});
