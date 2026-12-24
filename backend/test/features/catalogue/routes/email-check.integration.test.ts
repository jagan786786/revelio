/** Confirming that a showroom's email address is really the showroom's. */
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
    expect((await send()).body?.code).toBe("no_email");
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
