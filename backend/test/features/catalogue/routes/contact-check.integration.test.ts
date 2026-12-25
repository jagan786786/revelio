/** Confirming that a showroom's email address or WhatsApp number is really the showroom's. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createIntegrationApp } from "../../../../src/testing/integration-app.js";

const provider = vi.fn<typeof fetch>();
let api: Awaited<ReturnType<typeof createIntegrationApp>>;
beforeEach(async () => {
  vi.stubGlobal("fetch", provider);
  provider.mockReset();
  provider.mockImplementation(() => Promise.resolve(new Response("{}")));
  api = await createIntegrationApp({
    BREVO_API_KEY: "xkeysib-test",
    EMAIL_FROM: "FairQuote <a@b.example>",
  });
  await address("sales@deccan.example");
});
afterEach(async () => {
  await api.close();
  vi.unstubAllGlobals();
});

/** Somebody else (not one of these admins) types it. */
const typed = async (channel: "email" | "whatsapp", value: string | null) => {
  await api.pool.query(
    channel === "email"
      ? "UPDATE showrooms SET email = $1 WHERE id = 'deccan-auto'"
      : "UPDATE showrooms SET whatsapp = $1 WHERE id = 'deccan-auto'",
    [value],
  );
  await api.pool.query(
    `INSERT INTO showroom_contact_entries (showroom_id, channel, contact_version, created_by)
     SELECT id, $1::text, CASE $1::text WHEN 'email' THEN email_version ELSE whatsapp_version END,
            'user_editor' FROM showrooms WHERE id = 'deccan-auto' ON CONFLICT DO NOTHING`,
    [channel],
  );
};
const address = (email: string | null) => typed("email", email);
type Listed = { id: string; emailConfirmed?: boolean; whatsappConfirmed?: boolean };
const listed = async (token = "editor-token") => {
  const list = await api.call<{ data: Listed[] }>(token, "GET", "/v1/admin/showrooms");
  return list.body.data.find(({ id }) => id === "deccan-auto") ?? { id: "" };
};
/** Saves the showroom on its page, changed or not. */
const save = async (token: string, over: object = {}) => {
  const { id, emailConfirmed: _e, whatsappConfirmed: _w, ...showroom } = await listed(token);
  const path = `/v1/admin/showrooms/${id}`;
  const saved = await api.call(token, "PUT", path, { ...showroom, ...over });
  expect(saved.status, JSON.stringify(saved.body)).toBe(200);
};
const WHATSAPP_PATH = "/v1/admin/showrooms/deccan-auto/whatsapp-check";
const NUMBER = "+919849012302";
const state = (whatsapp: string, token = "admin-token") =>
  post(WHATSAPP_PATH, { whatsapp, how: "Rang the number on the brand's site" }, token);
const PATH = "/v1/admin/showrooms/deccan-auto/email-check";
const post = (path: string, body?: object, token = "admin-token") =>
  api.call<{ code: string } | null>(token, "POST", path, body);
const send = () => post(PATH);
const confirm = (code: string) => post(`${PATH}/confirm`, { code });
const codeSent = () => {
  const body = JSON.parse(provider.mock.calls.at(-1)?.[1]?.body as string) as {
    textContent: string;
  };
  return /Your code: (\d{6})/.exec(body.textContent)?.[1] ?? "";
};
const other = (code: string) => (code === "000000" ? "000001" : "000000");
const confirmed = async () => (await listed()).emailConfirmed;

describe("a showroom's email address", () => {
  it("is confirmed by the code we sent there, until the address changes", async () => {
    expect((await send()).status).toBe(204);
    expect(await confirmed()).toBe(false);
    expect((await confirm(codeSent())).status).toBe(204);
    expect(await confirmed()).toBe(true);
    await address("someone@else.example");
    expect(await confirmed()).toBe(false);
    await address("sales@deccan.example"); // back again: it may be somebody else's by now
    expect(await confirmed()).toBe(false);
  });

  it("takes only the latest code, and only for the address it went to", async () => {
    await send();
    const first = codeSent();
    await send();
    const second = codeSent();
    if (first !== second) expect((await confirm(first)).body?.code).toBe("wrong_code");
    await address("someone@else.example");
    expect((await confirm(second)).body?.code).toBe("no_code");
    await address("sales@deccan.example");
    expect((await confirm(second)).body?.code).toBe("no_code");
  });

  it("can't be guessed: five tries, also when they come at once", async () => {
    await send();
    const right = codeSent();
    const tries = await Promise.all(Array.from({ length: 5 }, () => confirm(other(right))));
    expect(tries.map((one) => one.body?.code)).toEqual(Array(5).fill("wrong_code"));
    expect((await confirm(right)).body?.code).toBe("no_code");
  });

  it("says why nothing was sent, and keeps no code then", async () => {
    provider.mockImplementationOnce(() =>
      Promise.resolve(Response.json({ code: "invalid_parameter" }, { status: 400 })),
    );
    expect((await send()).body?.code).toBe("email_refused");
    await address(null);
    expect((await send()).body?.code).toBe("no_address");
    const stored = await api.pool.query("SELECT 1 FROM showroom_email_checks");
    expect(stored.rowCount).toBe(0);
  });

  it("isn't for those who type the addresses, and the code is never stored", async () => {
    for (const token of ["editor-token", "support-token", "user-token"]) {
      expect((await post(PATH, undefined, token)).status).toBe(403);
      expect((await post(`${PATH}/confirm`, { code: "123456" }, token)).status).toBe(403);
    }
    await send();
    const { rows } = await api.pool.query("SELECT * FROM showroom_email_checks");
    expect(JSON.stringify(rows)).not.toContain(codeSent());
  });

  it("a WhatsApp number is confirmed by an admin's word, which is kept", async () => {
    const isConfirmed = async () => (await listed()).whatsappConfirmed;
    await typed("whatsapp", NUMBER);
    expect((await post(WHATSAPP_PATH)).status).toBe(400); // an app from before this, too
    expect((await post(WHATSAPP_PATH, { whatsapp: NUMBER, how: "yes" })).status).toBe(400);
    expect((await state(NUMBER, "editor-token")).status).toBe(403);
    expect((await state(NUMBER)).status).toBe(204);
    expect(await isConfirmed()).toBe(true);
    expect(await confirmed()).toBe(false); // the email address
    const { rows } = await api.pool.query(
      "SELECT whatsapp, confirmed_how, created_by FROM showroom_whatsapp_checks",
    );
    expect(rows).toEqual([
      {
        whatsapp: NUMBER,
        confirmed_how: "Rang the number on the brand's site",
        created_by: "user_admin",
      },
    ]);

    await typed("whatsapp", "+919000000000");
    // The page still showed the number before.
    expect((await state(NUMBER)).body?.code).toBe("contact_changed");
    await typed("whatsapp", NUMBER);
    expect(await isConfirmed()).toBe(false);
  });

  it("a WhatsApp number confirmed only by a code the admin had seen doesn't count", async () => {
    await api.pool.query(
      `INSERT INTO showroom_whatsapp_checks
         (showroom_id, whatsapp, whatsapp_version, code_hash, created_by, confirmed_at)
       SELECT id, whatsapp, whatsapp_version, 'x', 'user_admin', now() FROM showrooms
        WHERE id = 'deccan-auto'`,
    );
    expect((await listed()).whatsappConfirmed).toBe(false);
  });

  it("two admins who both saved an old showroom can still confirm it between them", async () => {
    // Saved by both before anyone recorded who typed what: nobody is on record.
    await api.pool.query(
      `INSERT INTO admin_activity (created_by, action, entity_type, entity_id, details)
       SELECT who, 'showroom.updated', 'showroom', 'deccan-auto', '{}'
         FROM unnest(ARRAY['user_admin', 'user_reviewer']) AS who`,
    );
    expect((await state(NUMBER)).body?.code).toBe("unknown_author");
    expect((await state(NUMBER, "reviewer-token")).body?.code).toBe("unknown_author");
    await save("reviewer-token"); // unchanged: they answer for what is there
    expect((await state(NUMBER, "reviewer-token")).body?.code).toBe("own_entry");
    expect((await state(NUMBER)).status).toBe(204);
  });

  it("whoever typed it can't confirm it; an unrelated edit doesn't change who that is", async () => {
    const as = (token: string) => post(PATH, undefined, token);
    await save("admin-token", { email: "typed@deccan.example" });
    expect((await as("admin-token")).body?.code).toBe("own_entry");
    expect((await as("reviewer-token")).status).toBe(204);
    const code = codeSent();
    // Knowing the code doesn't help the one who typed the address.
    expect((await confirm(code)).body?.code).toBe("own_entry");

    await save("reviewer-token", { openingHours: "Daily 10:00–18:00" });
    expect((await as("admin-token")).body?.code).toBe("own_entry");
    expect((await post(`${PATH}/confirm`, { code }, "reviewer-token")).status).toBe(204);

    await save("reviewer-token", { email: "newer@deccan.example" });
    expect((await as("reviewer-token")).body?.code).toBe("own_entry");
    expect((await as("admin-token")).status).toBe(204);
  });

  it("leaves no trace of an admin who closes their account while the code is being sent", async () => {
    let closing: Promise<{ status: number }> | undefined;
    provider.mockImplementationOnce(async () => {
      closing = api.call("admin-token", "DELETE", "/v1/me");
      await new Promise((resolve) => setTimeout(resolve, 200));
      return new Response("{}");
    });
    expect((await send()).status).toBe(204);
    expect((await closing)?.status).toBeLessThan(300);
    const { rows } = await api.pool.query("SELECT created_by FROM showroom_email_checks");
    expect(rows).toEqual([{ created_by: "erased" }]);
  });
});
