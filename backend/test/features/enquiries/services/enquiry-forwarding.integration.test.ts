/** Passing a new enquiry on to its showroom, from the buyer's request to the emails sent. */
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

const KEY = Buffer.from("the-webhook-key");
type Sent = { to: string[]; subject: string; text: string; key: string | null };

const provider = vi.fn<typeof fetch>();
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
const confirm = (showroomId: string) =>
  api.pool.query(
    `INSERT INTO showroom_email_checks (showroom_id, email, email_version, code_hash, created_by, confirmed_at)
     SELECT id, email, email_version, 'x', 'user_admin', now() FROM showrooms WHERE id = $1`,
    [showroomId],
  );
const start = async (showroomEmails: "on" | "off") => {
  api = await createIntegrationApp({
    SHOWROOM_ENQUIRY_EMAILS: showroomEmails,
    ENQUIRY_ALERT_EMAILS: "team@fairquote.example",
    RESEND_API_KEY: "re_test",
    RESEND_WEBHOOK_SECRET: `whsec_${KEY.toString("base64")}`,
    EMAIL_FROM: "FairQuote <hello@fairquote.example>",
  });
  await api.pool.query(
    "UPDATE showrooms SET email = 'sales@deccan.example' WHERE id = 'deccan-auto'",
  );
  await confirm("deccan-auto");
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

/** The provider's report about one enquiry's email. */
const reported = async (enquiryId: string, type = "email.bounced", key = KEY) => {
  const payload = JSON.stringify({ type, data: { tags: { enquiry_id: enquiryId } } });
  const at = String(Math.floor(Date.now() / 1_000));
  const signature = createHmac("sha256", key).update(`msg.${at}.${payload}`).digest("base64");
  const response = await api.app.inject({
    method: "POST",
    url: "/v1/webhooks/resend",
    headers: {
      "content-type": "application/json",
      ...{ "svix-id": "msg", "svix-timestamp": at, "svix-signature": `v1,${signature}` },
    },
    payload,
  });
  await settle();
  return response.statusCode;
};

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

  it("leaves it to the team until the showroom has confirmed the address it has now", async () => {
    await api.pool.query(
      "UPDATE showrooms SET email = 'new@deccan.example' WHERE id = 'deccan-auto'",
    );
    const id = await enquire();
    expect(sent().map((email) => email.to[0])).toEqual(["team@fairquote.example"]);
    expect((await detail(id)).enquiry.status).toBe("new");
  });

  it("doesn't take an enquiry back from the team when emailing becomes possible", async () => {
    await api.pool.query(
      "UPDATE showrooms SET email = 'new@deccan.example' WHERE id = 'deccan-auto'",
    );
    provider.mockImplementationOnce(() => Promise.resolve(new Response("", { status: 503 })));
    const id = await enquire(); // the team's alert fails, so all of it is tried again
    await confirm("deccan-auto");
    await retryNow();
    expect(sent().map((email) => email.to[0])).toEqual([
      "team@fairquote.example",
      "team@fairquote.example",
    ]);
    expect((await detail(id)).enquiry.status).toBe("new");
  });

  it("holds the enquiry while it is being emailed: staff can't pass it on as well", async () => {
    let byHand: Promise<{ status: number }> | undefined;
    provider.mockImplementationOnce(async (_url, init) => {
      const { tags } = JSON.parse(init?.body as string) as { tags: { value: string }[] };
      const path = `/v1/admin/enquiries/${tags[0]?.value ?? ""}`;
      byHand = api.call("support-token", "PATCH", path, { status: "sent" });
      await new Promise((resolve) => setTimeout(resolve, 200));
      return new Response("{}");
    });
    const id = await enquire();
    expect((await byHand)?.status).toBe(409); // told that it has gone already
    const { events } = await detail(id);
    expect(events.map((event) => event.details)).toEqual([{ via: "email" }]);
  });

  it("a buyer who closes their account meanwhile waits, and isn't emailed about afterwards", async () => {
    provider.mockImplementationOnce(() => Promise.resolve(new Response("", { status: 503 })));
    await enquire();
    expect((await api.call("user-token", "DELETE", "/v1/me")).status).toBeLessThan(300);
    await retryNow();
    expect(sent()).toHaveLength(1);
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
    expect(after.notes[0]?.body).toContain("didn't arrive");
    // Handled again, as after a crash: no second email to the showroom, no second note.
    await api.pool.query("UPDATE outbox_events SET delivered_at = NULL");
    await retryNow();
    expect(sent().filter((email) => email.to[0] === "sales@deccan.example")).toHaveLength(1);
    expect((await detail(id)).notes).toHaveLength(1);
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

describe("when the email comes back", () => {
  beforeEach(() => start("on"));

  it("puts the enquiry back in the inbox and tells the team, once", async () => {
    const id = await enquire();
    expect((await detail(id)).enquiry.status).toBe("sent");
    expect(await reported(id)).toBe(204);
    expect(await reported(id)).toBe(204);
    const after = await detail(id);
    expect(after.enquiry).toMatchObject({ status: "new", showroomEmailFailed: true });
    expect(after.notes.map((note) => note.body)).toEqual([
      expect.stringContaining("didn't arrive"),
    ]);
    expect(after.events.map((event) => event.action)).toEqual([
      "enquiry.sent",
      "enquiry.email_failed",
    ]);
    // The buyer was told that the showroom has it, and now that it hasn't yet.
    const told = await api.pool.query<{ title: string }>(
      "SELECT title FROM notifications WHERE user_id = 'user_buyer' ORDER BY created_at, id",
    );
    expect(told.rows.map((row) => row.title)).toEqual([
      "Deccan Auto has your enquiry",
      "Enquiry open again: Deccan Auto",
    ]);
    // Handled again: still one note.
    await api.pool.query("UPDATE outbox_events SET delivered_at = NULL");
    await retryNow();
    expect((await detail(id)).notes).toHaveLength(1);
    // The showroom isn't tried again.
    expect(sent().filter((email) => email.to[0] === "sales@deccan.example")).toHaveLength(1);
    expect(sent()[1]?.to[0]).toBe("team@fairquote.example");
  });

  it("leaves it alone when staff have passed it on themselves since", async () => {
    const id = await enquire();
    const path = `/v1/admin/enquiries/${id}`;
    await api.call("support-token", "PATCH", path, { status: "closed", reason: "other" });
    await api.call("support-token", "PATCH", path, { status: "new" });
    await api.call("support-token", "PATCH", path, { status: "sent" });
    await reported(id);
    expect((await detail(id)).enquiry.status).toBe("sent");
  });

  it("a report that is faster than we are waits its turn", async () => {
    let report: Promise<number> | undefined;
    provider.mockImplementationOnce(async (_url, init) => {
      const { tags } = JSON.parse(init?.body as string) as { tags: { value: string }[] };
      report = reported(tags[0]?.value ?? "");
      await new Promise((resolve) => setTimeout(resolve, 200));
      return new Response("{}");
    });
    const id = await enquire();
    expect(await report).toBe(204);
    await settle();
    const after = await detail(id);
    expect(after.enquiry.status).toBe("new");
    expect(after.notes).toHaveLength(1);
  });

  it("ignores a forged report, and one that says it arrived", async () => {
    const id = await enquire();
    expect(await reported(id, "email.bounced", Buffer.from("guess"))).toBe(401);
    expect(await reported(id, "email.delivered")).toBe(204);
    expect(await reported("not-an-enquiry")).toBe(204);
    expect((await detail(id)).enquiry.status).toBe("sent");
  });
});

it("switched off, it only tells the team", async () => {
  await start("off");
  const id = await enquire();
  expect(sent().map((email) => email.to)).toEqual([["team@fairquote.example"]]);
  expect((await detail(id)).enquiry.status).toBe("new");
});
