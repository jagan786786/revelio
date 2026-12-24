import { describe, expect, it, vi } from "vitest";
import { EmailRefusedError, ResendEmailSender } from "../../../src/shared/email/email-sender.js";

const email = { to: ["a@fairquote.in"], subject: "Hi", text: "Hello", idempotencyKey: "k1" };

describe("ResendEmailSender", () => {
  it("sends once per key", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}"));
    await new ResendEmailSender({ apiKey: "re_x", from: "FairQuote", fetch: fetchImpl }).send(
      email,
    );
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe("https://api.resend.com/emails");
    expect(new Headers(init?.headers).get("idempotency-key")).toBe("k1");
  });

  it("rejects when the provider refuses, without the recipients in the message", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("a@fairquote.in", { status: 422 }));
    const sending = new ResendEmailSender({ apiKey: "re_x", from: "F", fetch: fetchImpl }).send(
      email,
    );
    await expect(sending).rejects.toThrow(/^email provider answered 422$/);
    await expect(sending).rejects.toBeInstanceOf(EmailRefusedError);
  });

  it.each([401, 403, 429, 500])(
    "%i is our problem or theirs: worth trying again",
    async (status) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status }));
      const sender = new ResendEmailSender({ apiKey: "re_x", from: "F", fetch: fetchImpl });
      await expect(sender.send(email)).rejects.not.toBeInstanceOf(EmailRefusedError);
    },
  );
});
