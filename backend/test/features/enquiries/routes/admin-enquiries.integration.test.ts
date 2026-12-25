/** Admin: finding, noting, closing and reopening enquiries, and the new-enquiry alert. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

type Enquiry = {
  id: string;
  buyerName: string;
  status: string;
  closeReason: string | null;
  showroomContact: { phone: string; whatsapp: string | null; unconfirmed: string[] };
};
type Detail = {
  enquiry: Enquiry;
  notes: { body: string; by: string }[];
  events: { action: string; by: string; details: Record<string, unknown> }[];
};

let api: Awaited<ReturnType<typeof createIntegrationApp>>;
const provider = vi.fn<typeof fetch>();

beforeAll(async () => {
  vi.stubGlobal("fetch", provider);
  api = await createIntegrationApp({
    ENQUIRY_ALERT_EMAILS: "team@fairquote.example",
    BREVO_API_KEY: "xkeysib-test",
    EMAIL_FROM: "FairQuote <alerts@fairquote.example>",
    APP_URL: "https://app.fairquote.example",
  });
});
afterEach(() => provider.mockReset());
afterAll(async () => {
  await api.close();
  vi.unstubAllGlobals();
});

async function add(buyerName: string, phone: string, showroomId = "deccan-auto") {
  const { rows } = await api.pool.query<{ id: string }>(
    `INSERT INTO enquiries (user_id, idempotency_key, showroom_id, variant_id, buyer_name, phone,
                            preferred_contact, consented_at)
     VALUES ('user_' || $1, 'key-' || gen_random_uuid(), $3, 'thar-lx-4wd-at', $1, $2, 'call', now())
     RETURNING id`,
    [buyerName, phone, showroomId],
  );
  return rows[0]?.id ?? "";
}
const inbox = async (query: string) =>
  (
    await api.call<{ data: Enquiry[] }>("admin-token", "GET", `/v1/admin/enquiries?${query}`)
  ).body.data.map((enquiry) => enquiry.buyerName);
const move = (id: string, body: object) =>
  api.call<Enquiry>("admin-token", "PATCH", `/v1/admin/enquiries/${id}`, body);
const detail = async (id: string) =>
  (await api.call<Detail>("admin-token", "GET", `/v1/admin/enquiries/${id}`)).body;

describe("search", () => {
  it("finds by name, number and reference, treats % as a character, and filters by showroom", async () => {
    const asha = await add("Asha Rao", "+919849011111");
    await add("100% Ravi", "+919849022222", "metro-motors");
    expect(await inbox("q=asha")).toEqual(["Asha Rao"]);
    expect(await inbox(`q=${encodeURIComponent("98490 22222")}`)).toEqual(["100% Ravi"]);
    expect(await inbox(`q=${asha.slice(0, 8).toUpperCase()}`)).toEqual(["Asha Rao"]);
    expect(await inbox(`q=${encodeURIComponent("0%")}`)).toEqual(["100% Ravi"]);
    expect(await inbox("q=zz%25")).toEqual([]);
    expect(await inbox("showroomId=metro-motors")).toEqual(["100% Ravi"]);
  });
});

describe("one enquiry", () => {
  it("keeps notes and a history of who did what, and can be reopened", async () => {
    const id = await add("Meena", "+919849033333");
    const note = await api.call("admin-token", "POST", `/v1/admin/enquiries/${id}/notes`, {
      body: "Wants a white one",
    });
    expect(note.status).toBe(201);

    expect((await move(id, { status: "closed", reason: "no_answer" })).body).toMatchObject({
      closeReason: "no_answer",
    });
    expect((await move(id, { status: "new" })).body).toMatchObject({
      status: "new",
      closeReason: null,
    });
    await move(id, { status: "closed", reason: "bought" });

    const { enquiry, notes, events } = await detail(id);
    expect(enquiry.showroomContact.phone).toMatch(/^\+91/);
    // Held back: nobody has confirmed that these are the showroom's.
    expect(enquiry.showroomContact).toMatchObject({ whatsapp: null, email: null });
    expect(enquiry.showroomContact.unconfirmed).toContain("whatsapp");
    expect(notes).toMatchObject([{ body: "Wants a white one", by: "user_admin" }]);
    expect(events.map((event) => event.action)).toEqual([
      "enquiry.closed",
      "enquiry.reopened",
      "enquiry.closed",
    ]);

    // The buyer hears about every change, also the second time it is closed.
    await api.outbox.idle();
    const { rows } = await api.pool.query<{ title: string }>(
      "SELECT title FROM notifications WHERE user_id = 'user_Meena' ORDER BY created_at",
    );
    expect(rows).toHaveLength(3);
  });

  it("refuses a reason unless closing", async () => {
    const id = await add("Kiran", "+919849044444");
    expect((await move(id, { status: "sent", reason: "bought" })).status).toBe(400);
  });

  it("blanks notes when the buyer closes their account, and refuses new ones", async () => {
    const id = await add("Leaving", "+919849055555");
    const path = `/v1/admin/enquiries/${id}/notes`;
    await api.call("admin-token", "POST", path, { body: "Prefers evenings" });
    await api.pool.query("UPDATE enquiries SET user_id = 'user_buyer' WHERE id = $1", [id]);

    const mine = await api.call<{ data?: unknown }>("user-token", "GET", "/v1/me/data");
    expect(JSON.stringify(mine.body)).toContain("Prefers evenings");
    expect((await api.call("user-token", "DELETE", "/v1/me")).status).toBeLessThan(300);

    const { rows } = await api.pool.query("SELECT body FROM enquiry_notes WHERE enquiry_id = $1", [
      id,
    ]);
    expect(rows).toEqual([{ body: null }]);
    expect((await api.call("admin-token", "POST", path, { body: "Hello" })).status).toBe(404);
  });
});

describe("new-enquiry alert", () => {
  const send = (key: string) =>
    api.app.inject({
      method: "POST",
      url: "/v1/enquiries",
      headers: { authorization: "Bearer other-token", "idempotency-key": key },
      payload: {
        showroomId: "deccan-auto",
        variantId: "thar-lx-4wd-at",
        buyerName: "Secret Name",
        phone: "9849066666",
        consent: true,
      },
    });

  it("emails the team without the buyer's details, once per enquiry", async () => {
    provider.mockImplementation(() => Promise.resolve(new Response("{}")));
    expect((await send("alert-key-1")).statusCode).toBe(201);
    expect((await send("alert-key-1")).statusCode).toBe(200); // a retry
    await api.outbox.idle();
    expect(provider).toHaveBeenCalledOnce();
    const body = provider.mock.calls[0]?.[1]?.body as string;
    expect(body).toContain("https://app.fairquote.example/admin/enquiries?q=");
    expect(body).not.toMatch(/Secret|66666/);
  });

  it("retries when the email provider is down", async () => {
    provider.mockImplementationOnce(() => Promise.resolve(new Response("", { status: 503 })));
    await send("alert-key-2");
    await api.outbox.idle();
    await api.pool.query(
      "UPDATE outbox_events SET next_attempt_at = now() WHERE delivered_at IS NULL",
    );
    provider.mockImplementation(() => Promise.resolve(new Response("{}")));
    api.outbox.wake();
    await api.outbox.idle();
    expect(provider).toHaveBeenCalledTimes(2);
  });
});
