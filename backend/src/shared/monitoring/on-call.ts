/** Tells the on-call owner: an error in the log always, and an email when addresses are set. */
import type { EmailSender } from "../email/email-sender.js";
import type { AppLogger } from "../logging/logger.js";
import type { Alert } from "./alert-monitor.js";

export type OnCallOptions = { recipients: string[]; environment: string };

export class OnCall {
  constructor(
    private readonly logger: AppLogger,
    private readonly email: EmailSender | null,
    private readonly options: OnCallOptions,
  ) {}

  notify = async (alert: Alert): Promise<void> => {
    const { name, status, message } = alert;
    this.logger[status === "firing" ? "error" : "info"]({ alert: name, status }, message);
    if (!this.email || this.options.recipients.length === 0) return;
    const prefix = { firing: "PROBLEM", resolved: "OK", test: "TEST" }[status];
    await this.email.send({
      to: this.options.recipients,
      subject: `${prefix} FairQuote API (${this.options.environment}): ${name}`,
      text: [message, "", "What to do: docs/operations.md, Alerts."].join("\n"),
      // By the minute: replicas that see the same problem together send one email.
      idempotencyKey: `alert-${name}-${status}-${new Date().toISOString().slice(0, 16)}`,
    });
  };
}
