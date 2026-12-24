import type { Role } from "../../../shared/auth/token-verifier.js";

export type RoleChange = { by: string; userId: string; from: Role; to: Role };

/**
 * How a requested change ended:
 * - changed:    it took effect;
 * - failed:     it did not;
 * - unresolved: the sign-in provider never answered, and someone has changed the role since, so
 *               nobody can tell any more.
 */
export type RoleOutcome = "changed" | "failed" | "unresolved";

/** A request nobody has written the end of. */
export type OpenRoleChange = {
  id: number;
  userId: string;
  /** Another change of this person's role was asked for after it. */
  overtaken: boolean;
};

/**
 * The record of role changes. It is written BEFORE the sign-in provider is asked, because the
 * two can't be saved together: a change can then be left unfinished in the log, but never
 * missing. Each change is closed by its own id, so two admins changing one person never close
 * each other's.
 */
export interface RoleLog {
  /** Records what is about to be asked for, and returns its id. */
  begin(change: RoleChange): Promise<number>;
  /** Writes how exactly that change ended. Does nothing if it already has an end. */
  close(id: number, outcome: RoleOutcome): Promise<void>;
  /** Requests still open after `minutes`: whoever made them has stopped trying. */
  openFor(minutes: number): Promise<OpenRoleChange[]>;
}
