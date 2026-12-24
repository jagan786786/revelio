/**
 * SERVICE: does this email address really belong to the showroom? Buyers' numbers go there by
 * themselves, so an address that was only typed in isn't enough. We email a code to it; staff ring
 * the showroom, which reads it out; entering it confirms the address.
 */
import { createHash, randomInt } from "node:crypto";
import { EmailRefusedError, type EmailSender } from "../../../shared/email/email-sender.js";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import { CatalogueShowroomNotFoundError, EmailCheckError } from "../errors/catalogue.errors.js";
import type { ShowroomEmailCheckRepository } from "../repositories/showroom-email-check.repository.js";

const hash = (showroomId: string, code: string) =>
  createHash("sha256").update(`${showroomId}:${code}`).digest("hex");

export class ShowroomEmailCheckService {
  constructor(
    private readonly checks: ShowroomEmailCheckRepository,
    /** null = email isn't set up. */
    private readonly email: EmailSender | null,
  ) {}

  async sendCode(showroomId: string, by: string): Promise<void> {
    const { email } = this;
    if (!email)
      throw httpErrors.serviceUnavailable("email_off", "Email isn't set up on this server.");
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    const outcome = await this.checks
      .start({ showroomId, codeHash: hash(showroomId, code), by }, (showroom, checkId) =>
        email.send({
          to: [showroom.email],
          subject: "FairQuote: please confirm this address",
          text: [
            `Hello ${showroom.name},`,
            "",
            "FairQuote would like to send you car buyers' enquiries at this address, each with the",
            "buyer's name and number.",
            "",
            `Your code: ${code}`,
            "",
            "We will ring you and ask for it. Didn't expect this? Then do nothing: without the code",
            "you get no enquiries.",
          ].join("\n"),
          idempotencyKey: `showroom-email-check-${String(checkId)}`,
        }),
      )
      .catch((error: unknown) => {
        if (error instanceof EmailRefusedError) {
          throw new EmailCheckError(
            "email_refused",
            "This address was refused. Check its spelling.",
          );
        }
        throw error;
      });
    if (outcome === "not_found") throw new CatalogueShowroomNotFoundError(showroomId);
    if (outcome === "no_email") {
      throw new EmailCheckError("no_email", "This showroom has no email address. Add it first.");
    }
  }

  async confirm(showroomId: string, code: string, by: string): Promise<void> {
    const outcome = await this.checks.confirm({ showroomId, codeHash: hash(showroomId, code), by });
    if (outcome === "not_found") throw new CatalogueShowroomNotFoundError(showroomId);
    if (outcome === "wrong_code") {
      throw new EmailCheckError("wrong_code", "That isn't the latest code we sent there.");
    }
    if (outcome === "no_code") {
      throw new EmailCheckError("no_code", "There is no code to confirm any more. Send a new one.");
    }
  }
}
