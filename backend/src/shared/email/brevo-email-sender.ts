/** Sends email through Brevo (brevo.com). No SDK: it is one HTTPS call. */
import { createHash } from "node:crypto";
import { z } from "zod";
import { EmailRefusedError, type Email, type EmailSender } from "./email-sender.js";

export type Sender = { name?: string | undefined; email: string };
export type BrevoOptions = { apiKey: string; from: Sender; fetch?: typeof fetch };

const ENDPOINT = "https://api.brevo.com/v3/smtp/email";
// Shorter than the 5 s a request waits for a row (pool.ts): an enquiry is held while it is emailed.
const TIMEOUT_MS = 4_000;

const failure = z.object({ code: z.string() });

/** Brevo's tags are plain words, so a name and its value travel as one: "name:value". */
export const toBrevoTag = (name: string, value: string) => `${name}:${value}`;

export class BrevoEmailSender implements EmailSender {
  constructor(private readonly options: BrevoOptions) {}

  /** Rejects unless the provider accepted it. The error never carries the recipients. */
  async send({ to, subject, text, idempotencyKey, tags = {} }: Email): Promise<void> {
    const { apiKey, from } = this.options;
    const brevoTags = Object.entries(tags).map(([name, value]) => toBrevoTag(name, value));
    const response = await (this.options.fetch ?? fetch)(ENDPOINT, {
      method: "POST",
      headers: { "api-key": apiKey, "content-type": "application/json" },
      body: JSON.stringify({
        sender: from,
        to: to.map((email) => ({ email })),
        subject,
        textContent: text,
        headers: { idempotencyKey: toUuid(idempotencyKey) },
        ...(brevoTags.length > 0 && { tags: brevoTags }), // an empty list is refused
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return;
    const code = await failureCode(response);
    // The same key again: it was accepted the first time, and we didn't hear the answer.
    if (code === "duplicate_parameter") return;
    const problem = `email provider answered ${response.status} ${code}`.trim();
    // Every other one can pass: no credits left today, a key or server address not allowed yet.
    throw code === "invalid_parameter" ? new EmailRefusedError(problem) : new Error(problem);
  }
}

/** Brevo's word for what is wrong. Its message is left out: it can quote an address. */
async function failureCode(response: Response): Promise<string> {
  const parsed = failure.safeParse(await response.json().catch(() => null));
  return parsed.success && /^[a-z_]{1,40}$/.test(parsed.data.code) ? parsed.data.code : "";
}

/** Brevo takes only UUIDs as keys. The same text always gives the same one, in version 4's form. */
function toUuid(text: string): string {
  const hex = createHash("sha256").update(text).digest("hex");
  const variant = ((parseInt(hex.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}
