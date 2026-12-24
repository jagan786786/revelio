/**
 * SERVICE: who works here and what they may do. Roles live in the sign-in provider (Clerk),
 * the one place the API reads them from, so there is no second list to fall out of step.
 */
import {
  isStaff,
  type Role,
  type TeamDirectory,
  type TeamMember,
} from "../../../shared/auth/token-verifier.js";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import type { OpenRoleChange, RoleLog } from "../repositories/role-log.repository.js";
import { MemberNotFoundError, OwnRoleError } from "../errors/team.errors.js";

/** Longer than any request can take, so a change still under way is left alone. */
const SETTLE_AFTER_MINUTES = 5;

export class TeamService {
  constructor(
    /** Null when Clerk isn't configured. */
    private readonly directory: TeamDirectory | null,
    private readonly log: RoleLog,
  ) {}

  async list(): Promise<TeamMember[]> {
    const members = await this.connected().listStaff();
    return members.sort((a, b) => a.name.localeCompare(b.name));
  }

  async addByEmail(email: string, role: Role, by: string): Promise<TeamMember> {
    const member = await this.connected().findByEmail(email);
    if (!member) throw new MemberNotFoundError();
    return this.setRole(member, role, by);
  }

  async changeRole(userId: string, role: Role, by: string): Promise<TeamMember> {
    const member = await this.connected().findById(userId);
    if (!member || !isStaff(member.role)) throw new MemberNotFoundError();
    return this.setRole(member, role, by);
  }

  /**
   * Writes the end of changes that were cut off (a crash, a lost answer), from what the sign-in
   * provider says now. Runs on a timer; safe to run anywhere, any number of times.
   */
  async settleInterrupted(): Promise<number> {
    if (!this.directory) return 0;
    const open = await this.log.openFor(SETTLE_AFTER_MINUTES);
    for (const change of open) await this.settle(change);
    return open.length;
  }

  private async setRole(member: TeamMember, role: Role, by: string): Promise<TeamMember> {
    const { userId, role: from } = member;
    if (userId === by) throw new OwnRoleError();
    if (from === role) return member;
    const id = await this.log.begin({ by, userId, from, to: role });
    try {
      await this.connected().setRole(userId, role, id);
    } catch (error) {
      // An error may only mean the answer was lost. If we can't look, it stays open and
      // settleInterrupted() looks later.
      await this.settle({ id, userId, overtaken: false }).catch(() => undefined);
      throw error;
    }
    await this.log.close(id, "changed");
    return { ...member, role, roleChangeId: id };
  }

  /** The role carries the id of the change that set it, so this can't credit another admin's. */
  private async settle({ id, userId, overtaken }: OpenRoleChange): Promise<void> {
    const member = await this.connected().findById(userId);
    if (member?.roleChangeId === id) await this.log.close(id, "changed");
    else await this.log.close(id, overtaken ? "unresolved" : "failed");
  }

  private connected(): TeamDirectory {
    if (!this.directory)
      throw httpErrors.serviceUnavailable("auth_unavailable", "Sign-in isn't configured.");
    return this.directory;
  }
}
