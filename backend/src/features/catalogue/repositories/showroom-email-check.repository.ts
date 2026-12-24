/** REPOSITORY (interface): codes sent to showrooms' email addresses. */
export type ShowroomToCheck = { name: string; email: string };
export type ConfirmOutcome = "confirmed" | "wrong_code" | "no_code" | "not_found";

export interface ShowroomEmailCheckRepository {
  /**
   * Stores a new code for the showroom's address as it is now, then calls `send`. If that throws,
   * nothing is stored and the code before it still counts.
   */
  start(
    check: { showroomId: string; codeHash: string; by: string },
    send: (showroom: ShowroomToCheck, checkId: number) => Promise<void>,
  ): Promise<"sent" | "not_found" | "no_email">;
  /** Compares with the latest code. Every wrong try counts, also of two at once. */
  confirm(attempt: { showroomId: string; codeHash: string; by: string }): Promise<ConfirmOutcome>;
}
