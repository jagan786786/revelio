/**
 * What Resend reports about an email after taking it: here, that it never arrived. Resend signs
 * its reports the way Svix does: HMAC-SHA256 over "id.timestamp.body", with a secret from its
 * dashboard. A report that isn't signed, or is old, is somebody else's.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const MAX_AGE_SECONDS = 5 * 60;

export type WebhookHeaders = Record<string, string | string[] | undefined>;

export function isSignedByResend(
  secret: string,
  headers: WebhookHeaders,
  body: string,
  now = new Date(),
): boolean {
  const { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": signatures } = headers;
  if (typeof id !== "string" || typeof timestamp !== "string" || typeof signatures !== "string") {
    return false;
  }
  const age = Math.abs(now.getTime() / 1_000 - Number(timestamp));
  if (!(age <= MAX_AGE_SECONDS)) return false; // also when it isn't a number
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest();
  // Several, while a secret is being changed: "v1,<base64> v1,<base64>".
  return signatures.split(" ").some((signature) => {
    const [version, value = ""] = signature.split(",");
    const given = Buffer.from(value, "base64");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
}

/** It didn't arrive and won't: refused by their server, never sent, or an address that bounced before. */
const NOT_DELIVERED = ["email.bounced", "email.failed", "email.suppressed"];

const report = z.object({
  type: z.string(),
  data: z.object({ tags: z.record(z.string(), z.string()).optional() }).optional(),
});

/** The tags of an email that will never arrive; null for every other report. */
export function undeliveredTags(body: string): Record<string, string> | null {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return null;
  }
  const parsed = report.safeParse(json);
  if (!parsed.success || !NOT_DELIVERED.includes(parsed.data.type)) return null;
  return parsed.data.data?.tags ?? null;
}
