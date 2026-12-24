/**
 * Sending email. The app depends on `EmailSender`; Resend (resend.com) is today's provider,
 * and another one is another implementation. No SDK: it is one HTTPS call.
 */
export type Email = {
  to: string[];
  subject: string;
  text: string;
  /** The same key never sends twice, so a retried delivery is safe (kept 24 h). */
  idempotencyKey: string;
  /** Comes back with the provider's reports about this email. Letters, digits, _ and - only. */
  tags?: Record<string, string>;
};

/** This email will never be accepted (a bad address, say): trying again is pointless. */
export class EmailRefusedError extends Error {}

export interface EmailSender {
  send(email: Email): Promise<void>;
}

export type ResendOptions = { apiKey: string; from: string; fetch?: typeof fetch };

const ENDPOINT = "https://api.resend.com/emails";
// Shorter than the 5 s a request waits for a row (pool.ts): an enquiry is held while it is emailed.
const TIMEOUT_MS = 4_000;

export class ResendEmailSender implements EmailSender {
  constructor(private readonly options: ResendOptions) {}

  /** Rejects unless the provider accepted it. The error never carries the recipients. */
  async send({ to, subject, text, idempotencyKey, tags = {} }: Email): Promise<void> {
    const response = await (this.options.fetch ?? fetch)(ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.options.apiKey}`,
        "content-type": "application/json",
        "idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({
        ...{ from: this.options.from, to, subject, text },
        tags: Object.entries(tags).map(([name, value]) => ({ name, value })),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return;
    const problem = `email provider answered ${response.status}`;
    throw [400, 422].includes(response.status)
      ? new EmailRefusedError(problem)
      : new Error(problem);
  }
}
