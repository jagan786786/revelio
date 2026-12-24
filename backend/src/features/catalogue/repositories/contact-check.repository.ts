/** REPOSITORY (interface): codes sent to showrooms' email addresses and WhatsApp numbers. */
export type CheckedChannel = "email" | "whatsapp";
export type ContactToCheck = { name: string; address: string };
/** `own`: refused, because this admin typed the address or number. */
export type StartOutcome = "sent" | "not_found" | "no_address" | "own";
export type ConfirmOutcome = "confirmed" | "wrong_code" | "no_code" | "not_found" | "own";
export type ContactCheck = {
  channel: CheckedChannel;
  showroomId: string;
  codeHash: string;
  by: string;
};

export interface ContactCheckRepository {
  /**
   * Stores a new code for what the showroom has now, then calls `send`. If that throws, nothing is
   * stored and the code before it still counts.
   */
  start(
    check: ContactCheck,
    send: (contact: ContactToCheck, checkId: number) => Promise<void>,
  ): Promise<StartOutcome>;
  /** Compares with the latest code. Every wrong try counts, also of two at once. */
  confirm(attempt: ContactCheck): Promise<ConfirmOutcome>;
}
