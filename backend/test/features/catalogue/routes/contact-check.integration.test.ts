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
    RESEND_API_KEY: "re_test",
    EMAIL_FROM: "FairQuote <a@b.example>",
  });
  await address("sales@deccan.example");
});
afterEach(async () => {
  await api.close();
  vi.unstubAllGlobals();
});

const address = (email: string | null) =>
  api.pool.query("UPDATE showrooms SET email = $1 WHERE id = 'deccan-auto'", [email]);
const PATH = "/v1/admin/showrooms/deccan-auto/email-check";
const post = (path: string, body?: object, token = "admin-token") =>
  api.call<{ code: string } | null>(token, "POST", path, body);
const send = () => post(PATH);
const confirm = (code: string) => post(`${PATH}/confirm`, { code });
const codeSent = () => {
  const body = JSON.parse(provider.mock.calls.at(-1)?.[1]?.body as string) as { text: string };
  return /Your code: (\d{6})/.exec(body.text)?.[1] ?? "";
};
const other = (code: string) => (code === "000000" ? "000001" : "000000");
const confirmed = async () => {
  const list = await api.call<{ data: { id: string; emailConfirmed: boolean }[] }>(
    "editor-token",
    "GET",
    "/v1/admin/showrooms",
  );
  return list.body.data.find((showroom) => showroom.id === "deccan-auto")?.emailConfirmed;
};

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
    provider.mockImplementationOnce(() => Promise.resolve(new Response("", { status: 422 })));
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

  it("a WhatsApp number works the same way, with the message written for the admin to send", async () => {
    const path = "/v1/admin/showrooms/deccan-auto/whatsapp-check";
    const written = await api.call<{ link: string }>("admin-token", "POST", path);
    expect(written.status, JSON.stringify(written.body)).toBe(201);
    const link = new URL(written.body.link);
    expect(link.href).toMatch(/^https:\/\/wa\.me\/919849012302\?/);
    const code = /Your code: (\d{6})/.exec(link.searchParams.get("text") ?? "")?.[1] ?? "";
    // A code for one isn't a code for the other.
    expect((await confirm(code)).body?.code).toBe("no_code");
    expect((await post(`${path}/confirm`, { code })).status).toBe(204);
    const state = async () => {
      const list = await api.call<{ data: { id: string; whatsappConfirmed: boolean }[] }>(
        "editor-token",
        "GET",
        "/v1/admin/showrooms",
      );
      return list.body.data.find(({ id }) => id === "deccan-auto")?.whatsappConfirmed;
    };
    expect(await state()).toBe(true);
    expect(await confirmed()).toBe(false); // the email address
    const change = (to: string) =>
      api.pool.query("UPDATE showrooms SET whatsapp = $1 WHERE id = 'deccan-auto'", [to]);
    await change("+919000000000");
    await change("+919849012302");
    expect(await state()).toBe(false);
  });

  it("whoever typed it can't confirm it; an unrelated edit doesn't change who that is", async () => {
    type Listed = { id: string; emailConfirmed?: boolean; whatsappConfirmed?: boolean };
    const save = async (token: string, over: object) => {
      const list = await api.call<{ data: Listed[] }>(token, "GET", "/v1/admin/showrooms");
      const found = list.body.data.find(({ id }) => id === "deccan-auto") ?? { id: "" };
      const { id, emailConfirmed: _e, whatsappConfirmed: _w, ...showroom } = found;
      const path = `/v1/admin/showrooms/${id}`;
      const saved = await api.call(token, "PUT", path, { ...showroom, ...over });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    };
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
