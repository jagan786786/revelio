import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isSignedByResend, undeliveredTags } from "../../../src/shared/email/resend-webhook.js";

const NOW = new Date("2026-12-24T10:00:00Z");
const key = Buffer.from("a-secret-key-of-ours");
const secret = `whsec_${key.toString("base64")}`;
const body = '{"type":"email.bounced"}';
const sign = (at: number, text = body, id = "msg_1") => ({
  "svix-id": id,
  "svix-timestamp": String(at),
  "svix-signature": `v1,${createHmac("sha256", key)
    .update(`${id}.${String(at)}.${text}`)
    .digest("base64")}`,
});
const seconds = NOW.getTime() / 1_000;

describe("isSignedByResend", () => {
  it("accepts its signature, also as one of several", () => {
    const headers = sign(seconds);
    expect(isSignedByResend(secret, headers, body, NOW)).toBe(true);
    const several = { ...headers, "svix-signature": `v1,b2xk ${headers["svix-signature"]}` };
    expect(isSignedByResend(secret, several, body, NOW)).toBe(true);
  });

  it("agrees with the example in Svix's documentation", () => {
    const headers = {
      "svix-id": "msg_p5jXN8AQM9LWM0D4loKWxJek",
      "svix-timestamp": "1614265330",
      "svix-signature": "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
    };
    const at = new Date(1_614_265_330_000);
    const example = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
    expect(isSignedByResend(example, headers, '{"test": 2432232314}', at)).toBe(true);
  });

  it.each([
    ["another body", sign(seconds), `${body} `],
    ["an old report sent again", sign(seconds - 301), body],
    ["a time that isn't one", { ...sign(seconds), "svix-timestamp": "soon" }, body],
    ["no signature", {}, body],
    ["an empty signature", { ...sign(seconds), "svix-signature": "v1," }, body],
  ])("refuses %s", (_what, headers, text) => {
    expect(isSignedByResend(secret, headers, text, NOW)).toBe(false);
  });
});

describe("undeliveredTags", () => {
  const report = (type: string) => JSON.stringify({ type, data: { tags: { enquiry_id: "1" } } });

  it.each(["email.bounced", "email.failed", "email.suppressed"])("%s didn't arrive", (type) => {
    expect(undeliveredTags(report(type))).toEqual({ enquiry_id: "1" });
  });

  it.each([
    ["delivered", report("email.delivered")],
    ["late, but still being tried", report("email.delivery_delayed")],
    ["without tags", '{"type":"email.bounced","data":{}}'],
    ["not JSON", "oops"],
  ])("ignores one that is %s", (_what, text) => {
    expect(undeliveredTags(text)).toBeNull();
  });
});
