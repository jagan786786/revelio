/** Passing a new enquiry on to its showroom, from the buyer's request to the emails sent. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

type Sent = { to: string[]; subject: string; text: string; key: string | null };

const provider = vi.fn<typeof fetch>();
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
const start = async (showroomEmails: "on" | "off") => {
  api = await createIntegrationApp({
    SHOWROOM_ENQUIRY_EMAILS: showroomEmails,
    ENQUIRY_ALERT_EMAILS: "team@fairquote.example",
    RESEND_API_KEY: "re_test",
    EMAIL_FROM: "FairQuote <hello@fairquote.example>",
  });
  await api.pool.query(
    "UPDATE showrooms SET email = 'sales@deccan.example' WHERE id = 'deccan-auto'",
  );
  await api.pool.query("UPDATE showrooms SET email = NULL WHERE id = 'metro-motors'");
};
beforeEach(() => {
  vi.stubGlobal("fetch", provider);
  provider.mockReset();
  provider.mockImplementation(() => Promise.resolve(new Response("{}")));
});
afterEach(async () => {
  await api.close();
  vi.unstubAllGlobals();
});

const sent = (): Sent[] =>
  provider.mock.calls.map(([, init]) => ({
    ...(JSON.parse(init?.body as string) as Omit<Sent, "key">),
    key: new Headers(init?.headers).get("idempotency-key"),
  }));
const enquire = async (showroomId = "deccan-auto") => {
  const response = await api.app.inject({
    method: "POST",
    url: "/v1/enquiries",
    headers: { authorization: "Bearer user-token", "idempotency-key": crypto.randomUUID() },
    payload: {
      showroomId,
      variantId: "thar-lx-4wd-at",
      buyerName: "Ravi Teja",
      phone: "98490 12345",
      preferredContact: "call",
      message: "After six, please",
      consent: true,
    },
  });
  expect(response.statusCode, response.body).toBe(201);
  await settle();
  return response.json<{ enquiry: { id: string } }>().enquiry.id;
};
const settle = async () => {
  api.outbox.wake();
  await api.outbox.idle();
};
const retryNow = async () => {
  await api.pool.query("UPDATE outbox_events SET next_attempt_at = now()");
  await settle();
};
type Detail = {
  enquiry: { status: string };
  notes: { body: string }[];
  events: { action: string; by: string; details: object }[];
};
const detail = async (id: string) =>
  (await api.call<Detail>("support-token", "GET", `/v1/admin/enquiries/${id}`)).body;
const buyerWasTold = async () =>
  (await api.pool.query("SELECT 1 FROM notifications WHERE user_id = 'user_buyer'")).rowCount;

describe("with showroom emails on", () => {
  beforeEach(() => start("on"));

  it("emails the showroom, marks the enquiry as passed on and tells the buyer", async () => {
    const id = await enquire();
    const [email, ...others] = sent();
    expect(others).toEqual([]); // nobody on the team has to do anything
    expect(email).toMatchObject({
      to: ["sales@deccan.example"],
      key: `enquiry-to-showroom-${id}`,
    });
    for (const part of ["Ravi Teja", "+919849012345", "After six, please", "a phone call"]) {
      expect(email?.text).toContain(part);
    }
    expect(email?.subject).not.toMatch(/Ravi|98490/);
    expect(await detail(id)).toMatchObject({
      enquiry: { status: "sent" },
      events: [{ action: "enquiry.sent", by: "fairquote", details: { via: "email" } }],
    });
    expect(await buyerWasTold()).toBe(1);
  });

  it("leaves it to the team when the showroom has no address", async () => {
    const id = await enquire("metro-motors");
    expect(sent().map((email) => email.to)).toEqual([["team@fairquote.example"]]);
    expect(sent()[0]?.text).not.toMatch(/Ravi|98490/);
    expect((await detail(id)).enquiry.status).toBe("new");
    expect(await buyerWasTold()).toBe(0);
  });

  it("leaves it to the team, with a note, when the address is refused", async () => {
    provider.mockImplementationOnce(() => Promise.resolve(new Response("", { status: 422 })));
    const id = await enquire();
    expect(sent().map((email) => email.to[0])).toEqual([
      "sales@deccan.example",
      "team@fairquote.example",
    ]);
    const after = await detail(id);
    expect(after.enquiry.status).toBe("new");
    expect(after.notes[0]?.body).toContain("refused");
    await retryNow();
    expect(sent()).toHaveLength(2); // it isn't tried for ever
  });

  it("tries again when the provider is down, and never emails twice once it worked", async () => {
    provider.mockImplementationOnce(() => Promise.resolve(new Response("", { status: 503 })));
    const id = await enquire();
    expect((await detail(id)).enquiry.status).toBe("new");
    await retryNow();
    expect((await detail(id)).enquiry.status).toBe("sent");
    expect(new Set(sent().map((email) => email.key)).size).toBe(1);
    // Handled again, as after a crash: it is no longer new.
    await api.pool.query("UPDATE outbox_events SET delivered_at = NULL");
    await retryNow();
    expect(sent()).toHaveLength(2);
    expect(await buyerWasTold()).toBe(1);
  });

  it("doesn't email an enquiry someone passed on or closed meanwhile", async () => {
    provider.mockImplementationOnce(() => Promise.resolve(new Response("", { status: 503 })));
    const id = await enquire();
    const path = `/v1/admin/enquiries/${id}`;
    await api.call("support-token", "PATCH", path, { status: "closed", reason: "duplicate" });
    await retryNow();
    expect(sent()).toHaveLength(1);
    expect((await detail(id)).enquiry.status).toBe("closed");
  });
});

it("switched off, it only tells the team", async () => {
  await start("off");
  const id = await enquire();
  expect(sent().map((email) => email.to)).toEqual([["team@fairquote.example"]]);
  expect((await detail(id)).enquiry.status).toBe("new");
});
