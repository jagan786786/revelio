/** REPOSITORY (interface): is a showroom's email address or WhatsApp number really the showroom's? */
export type CheckedChannel = "email" | "whatsapp";
export type ContactToCheck = { name: string; address: string };

/**
 * Why nothing can be confirmed. `own`: this admin typed it. `unknown_author`: nobody is on record
 * as having typed it, so we can't tell whether this admin did.
 */
export type Refusal = "not_found" | "no_address" | "own" | "unknown_author";
export type StartOutcome = "sent" | Refusal;
export type ConfirmOutcome = "confirmed" | "wrong_code" | "no_code" | Refusal;
/** `changed`: the showroom has another number now than the one that was checked. */
export type StatementOutcome = "confirmed" | "changed" | Refusal;

export type EmailCheck = { showroomId: string; codeHash: string; by: string };
export type WhatsAppStatement = {
  showroomId: string;
  /** The number that was checked. */
  whatsapp: string;
  /** How, in the admin's words. */
  how: string;
  by: string;
};

export interface ContactCheckRepository {
  /**
   * Stores a new code for the address the showroom has now, then calls `send`. If that throws,
   * nothing is stored and the code before it still counts.
   */
  startEmail(
    check: EmailCheck,
    send: (contact: ContactToCheck, checkId: number) => Promise<void>,
  ): Promise<StartOutcome>;
  /** Compares with the latest code. Every wrong try counts, also of two at once. */
  confirmEmail(attempt: EmailCheck): Promise<ConfirmOutcome>;
  /** Keeps an admin's word that they checked the number. */
  confirmWhatsApp(statement: WhatsAppStatement): Promise<StatementOutcome>;
}
