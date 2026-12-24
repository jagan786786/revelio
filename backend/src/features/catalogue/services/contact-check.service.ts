/**
 * SERVICE: is this email address or WhatsApp number really the showroom's? Buyers' names and numbers
 * go there, so what was only typed in isn't enough. A code goes to it; an admin (not the one who
 * typed it) rings the showroom, which reads it out; entering it confirms the address.
 */
import { createHash, randomInt } from "node:crypto";
import { EmailRefusedError, type EmailSender } from "../../../shared/email/email-sender.js";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import { CatalogueShowroomNotFoundError, ContactCheckError } from "../errors/catalogue.errors.js";
import type {
  CheckedChannel,
  ContactCheckRepository,
  ContactToCheck,
  StartOutcome,
} from "../repositories/contact-check.repository.js";

const WORDS = { email: "email address", whatsapp: "WhatsApp number" } as const;

const newCode = () => String(randomInt(1_000_000)).padStart(6, "0");
const hash = (showroomId: string, code: string) =>
  createHash("sha256").update(`${showroomId}:${code}`).digest("hex");

const message = (name: string, where: string, code: string) =>
  [
    `Hello ${name},`,
    "",
    `FairQuote would like to send you car buyers' enquiries at this ${where}, each with the`,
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
    await this.start("email", showroomId, by, async ({ name, address }, code, checkId) => {
      try {
        await email.send({
          to: [address],
          subject: "FairQuote: please confirm this address",
          text: message(name, WORDS.email, code),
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
  }

  /**
   * A WhatsApp chat with the code written out, for the admin to send: we can't send it ourselves
   * without a Meta business account.
   */
  async writeWhatsAppCode(showroomId: string, by: string): Promise<{ link: string }> {
    let link = "";
    await this.start("whatsapp", showroomId, by, ({ name, address }, code) => {
      const text = encodeURIComponent(message(name, WORDS.whatsapp, code));
      link = `https://wa.me/${address.replace(/\D/g, "")}?text=${text}`;
      return Promise.resolve();
    });
    return { link };
  }

  async confirm(
    channel: CheckedChannel,
    showroomId: string,
    code: string,
    by: string,
  ): Promise<void> {
    const codeHash = hash(showroomId, code);
    const outcome = await this.checks.confirm({ channel, showroomId, codeHash, by });
    if (outcome === "wrong_code") {
      throw new ContactCheckError("wrong_code", "That isn't the latest code we sent there.");
    }
    if (outcome === "no_code") {
      throw new ContactCheckError(
        "no_code",
        "There is no code to confirm any more. Send a new one.",
      );
    }
    if (outcome !== "confirmed") throw refusal(outcome, channel, showroomId);
  }

  private async start(
    channel: CheckedChannel,
    showroomId: string,
    by: string,
    send: (contact: ContactToCheck, code: string, checkId: number) => Promise<void>,
  ): Promise<void> {
    const code = newCode();
    const outcome = await this.checks.start(
      { channel, showroomId, codeHash: hash(showroomId, code), by },
      (contact, checkId) => send(contact, code, checkId),
    );
    if (outcome !== "sent") throw refusal(outcome, channel, showroomId);
  }
}

function refusal(
  outcome: Exclude<StartOutcome, "sent">,
  channel: CheckedChannel,
  showroomId: string,
): Error {
  const what = WORDS[channel];
  if (outcome === "not_found") return new CatalogueShowroomNotFoundError(showroomId);
  if (outcome === "no_address") {
    return new ContactCheckError("no_address", `This showroom has no ${what}. Add it first.`);
  }
  return new ContactCheckError(
    "own_entry",
    `You entered this ${what}, so another admin has to confirm it.`,
  );
}
