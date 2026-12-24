/** Tells the on-call owner: an error in the log always, and an email when addresses are set. */
import { EmailRefusedError, type EmailSender } from "../email/email-sender.js";
import type { AppLogger } from "../logging/logger.js";
import type { Alert } from "./alert-monitor.js";

export type OnCallOptions = { recipients: string[]; environment: string };

export class OnCall {
  constructor(
    private readonly logger: AppLogger,
    private readonly email: EmailSender | null,
    private readonly options: OnCallOptions,
  ) {}

  /**
   * Rejects when someone couldn't be reached and trying again may help; those who were aren't
   * emailed twice (idempotency key). An address that is refused is logged: the others still count.
   */
  notify = async (alert: Alert): Promise<void> => {
    const { name, status, message } = alert;
    this.logger[status === "firing" ? "error" : "info"]({ alert: name, status }, message);
    const { email } = this;
    if (!email) return;
    // One email each: a mistyped address must not keep the alert from everybody else.
    const sent = await Promise.allSettled(
      this.options.recipients.map((to, index) => email.send(this.write(alert, to, index))),
    );
    const failures = sent.flatMap((one) =>
      one.status === "rejected" ? [one.reason as Error] : [],
    );
    const passing = failures.find((error) => !(error instanceof EmailRefusedError));
    if (passing) throw passing;
    if (failures.length === 0) return;
    const refused = { alert: name, refused: failures.length };
    this.logger.error(refused, "an ON_CALL_EMAILS address was refused: correct it");
    if (status === "test") throw new Error("An address in ON_CALL_EMAILS was refused.");
  };

  private write({ name, status, message, at }: Alert, to: string, index: number) {
    const prefix = { firing: "PROBLEM", resolved: "OK", test: "TEST" }[status];
    const when = at.toISOString().slice(0, 16);
    return {
      to: [to],
      subject: `${prefix} FairQuote API (${this.options.environment}): ${name}`,
      text: [
        message,
        `Seen at ${when.replace("T", " ")} UTC.`,
        "",
        "What to do: docs/operations.md, Alerts.",
      ].join("\n"),
      // By the minute it was seen: a retry, and replicas that see it together, send one email.
      idempotencyKey: `alert-${name}-${status}-${when}-${String(index)}`,
    };
  }
}
