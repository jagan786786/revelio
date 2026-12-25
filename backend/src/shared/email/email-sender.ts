/**
 * Sending email. The app depends on `EmailSender`; Brevo is today's provider
 * (brevo-email-sender.ts), and another one is another implementation.
 */
export type Email = {
  to: string[];
  subject: string;
  text: string;
  /** The same key never sends twice, so trying again soon is safe (Brevo keeps it 30 min). */
  idempotencyKey: string;
  /** Comes back with the provider's reports about this email. No colon in a name. */
  tags?: Record<string, string>;
};

/** This email will never be accepted (a bad address, say): trying again is pointless. */
export class EmailRefusedError extends Error {}

export interface EmailSender {
  send(email: Email): Promise<void>;
}
