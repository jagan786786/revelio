import { describe, expect, it, vi } from "vitest";
import { BrevoEmailSender } from "../../../src/shared/email/brevo-email-sender.js";
import { EmailRefusedError } from "../../../src/shared/email/email-sender.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const from = { name: "FairQuote", email: "hello@fairquote.example" };
const email = { to: ["a@fairquote.in"], subject: "Hi", text: "Hello", idempotencyKey: "k1" };

const setUp = (answer: () => Response) => {
  const fetchImpl = vi.fn<typeof fetch>(() => Promise.resolve(answer()));
  const sender = new BrevoEmailSender({ apiKey: "xkeysib-x", from, fetch: fetchImpl });
  const body = (call: number) =>
    JSON.parse(fetchImpl.mock.calls[call]?.[1]?.body as string) as {
      headers: { idempotencyKey: string };
    };
  return { sender, fetchImpl, body };
};
const accepted = () => Response.json({ messageId: "<1@smtp-relay>" }, { status: 201 });
const refused = (status: number, code: string) => () =>
  Response.json({ code, message: "a@fairquote.in is not right" }, { status });

describe("BrevoEmailSender", () => {
  it("sends what Brevo expects", async () => {
    const { sender, fetchImpl, body } = setUp(accepted);
    await sender.send({ ...email, tags: { enquiry_id: "7" } });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(new Headers(init?.headers).get("api-key")).toBe("xkeysib-x");
    expect(body(0)).toEqual({
      sender: from,
      to: [{ email: "a@fairquote.in" }],
      subject: "Hi",
      textContent: "Hello",
      headers: { idempotencyKey: expect.stringMatching(UUID) as string },
      tags: ["enquiry_id:7"],
    });
  });

  it("gives the same email the same key, and another one another", async () => {
    const { sender, body } = setUp(accepted);
    await sender.send(email);
    await sender.send(email);
    await sender.send({ ...email, idempotencyKey: "k2" });
    const key = (call: number) => body(call).headers.idempotencyKey;
    expect(key(1)).toBe(key(0));
    expect(key(2)).not.toBe(key(0));
    expect(body(0)).not.toHaveProperty("tags"); // none given
  });

  it("is content when Brevo already has it: the first answer got lost", async () => {
    const { sender } = setUp(refused(400, "duplicate_parameter"));
    await expect(sender.send(email)).resolves.toBeUndefined();
  });

  it("rejects an address Brevo refuses, without the address in the message", async () => {
    const sending = setUp(refused(400, "invalid_parameter")).sender.send(email);
    await expect(sending).rejects.toThrow(/^email provider answered 400 invalid_parameter$/);
    await expect(sending).rejects.toBeInstanceOf(EmailRefusedError);
  });

  it.each([
    ["no credits left today", refused(400, "not_enough_credits")],
    ["the same, by status", refused(402, "not_enough_credits")],
    ["a server address it doesn't know", refused(401, "unauthorized")],
    ["too many at once", () => new Response("", { status: 429 })],
    ["down", () => new Response("<html>", { status: 502 })],
  ])("%s: worth trying again", async (_what, answer) => {
    const error: unknown = await setUp(answer)
      .sender.send(email)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(EmailRefusedError);
  });
});
