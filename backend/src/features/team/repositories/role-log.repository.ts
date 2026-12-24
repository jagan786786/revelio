import type { Role } from "../../../shared/auth/token-verifier.js";

export type RoleChange = { by: string; userId: string; from: Role; to: Role };

/**
 * The record of role changes. It is written BEFORE the sign-in provider is asked, because the
 * two can't be saved together: a change can then be left unfinished in the log, but never missing.
 */
export interface RoleLog {
  /** Records what is about to be asked for. */
  begin(change: RoleChange): Promise<void>;
  /** Marks this person's latest unfinished change to `to` as done; nothing to do if none is. */
  finish(userId: string, to: Role): Promise<void>;
}
