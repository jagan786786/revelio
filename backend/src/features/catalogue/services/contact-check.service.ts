/**
 * SERVICE: is this email address or WhatsApp number really the showroom's? Buyers' names and numbers
 * go there, so what was only typed in isn't enough. Never confirmed by the admin who typed it.
 *
 * Email: we send a code there; the admin rings the showroom, which reads it out.
 * WhatsApp: we can't send anything without a Meta business account, and a code the admin sends is
 * one the admin already knows. So it is what it is: the admin's word, with how they checked it.
 */
import { createHash, randomInt } from "node:crypto";
import { EmailRefusedError, type EmailSender } from "../../../shared/email/email-sender.js";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import { CatalogueShowroomNotFoundError, ContactCheckError } from "../errors/catalogue.errors.js";
import type {
  CheckedChannel,
  ContactCheckRepository,
  Refusal,
  WhatsAppStatement,
} from "../repositories/contact-check.repository.js";

const WORDS = { email: "email address", whatsapp: "WhatsApp number" } as const;

const newCode = () => String(randomInt(1_000_000)).padStart(6, "0");
const hash = (showroomId: string, code: string) =>
  createHash("sha256").update(`${showroomId}:${code}`).digest("hex");

const message = (name: string, code: string) =>
  [
    `Hello ${name},`,
    "",
    "FairQuote would like to send you car buyers' enquiries at this email address, each with the",
    "buyer's name and number.",
    "",
    `Your code: ${code}`,
    "",
    "We will ring you and ask for it. Didn't expect this? Then do nothing: without the code",
    "you get no enquiries.",
  ].join("\n");

export class ContactCheckService {
  constructor(
    private readonly checks: ContactCheckRepository,
    /** null = email isn't set up. */
    private readonly email: EmailSender | null,
  ) {}

  /** Emails the code to the showroom. */
  async sendEmailCode(showroomId: string, by: string): Promise<void> {
    const { email } = this;
    if (!email) {
      throw httpErrors.serviceUnavailable("email_off", "Email isn't set up on this server.");
    }
    const code = newCode();
    const check = { showroomId, codeHash: hash(showroomId, code), by };
    const outcome = await this.checks.startEmail(check, async ({ name, address }, checkId) => {
      try {
        await email.send({
          to: [address],
          subject: "FairQuote: please confirm this address",
          text: message(name, code),
          idempotencyKey: `showroom-email-check-${String(checkId)}`,
        });
      } catch (error) {
        if (!(error instanceof EmailRefusedError)) throw error;
        throw new ContactCheckError(
          "email_refused",
          "This address was refused. Check its spelling.",
        );
      }
    });
    if (outcome !== "sent") throw refusal(outcome, "email", showroomId);
  }

  async confirmEmail(showroomId: string, code: string, by: string): Promise<void> {
    const check = { showroomId, codeHash: hash(showroomId, code), by };
    const outcome = await this.checks.confirmEmail(check);
    if (outcome === "confirmed") return;
    if (outcome === "wrong_code") {
      throw new ContactCheckError("wrong_code", "That isn't the latest code we sent there.");
    }
    if (outcome === "no_code") {
      throw new ContactCheckError(
        "no_code",
        "There is no code to confirm any more. Send a new one.",
      );
    }
    throw refusal(outcome, "email", showroomId);
  }

  /** The admin says that they checked the number, and how. */
  async confirmWhatsApp(statement: WhatsAppStatement): Promise<void> {
    const outcome = await this.checks.confirmWhatsApp(statement);
    if (outcome === "confirmed") return;
    if (outcome === "changed") {
      throw new ContactCheckError(
        "contact_changed",
        "This showroom has another WhatsApp number now. Reload the page and check that one.",
      );
    }
    throw refusal(outcome, "whatsapp", statement.showroomId);
  }
}

function refusal(outcome: Refusal, channel: CheckedChannel, showroomId: string): Error {
  const what = WORDS[channel];
  switch (outcome) {
    case "not_found":
      return new CatalogueShowroomNotFoundError(showroomId);
    case "no_address":
      return new ContactCheckError("no_address", `This showroom has no ${what}. Add it first.`);
    case "own":
      return new ContactCheckError(
        "own_entry",
        `You entered this ${what}, so another admin has to confirm it.`,
      );
    case "unknown_author":
      return new ContactCheckError(
        "unknown_author",
        `We don't know who entered this ${what}. One person opens the showroom, checks it and saves; then another admin can confirm it.`,
      );
  }
}
