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
import type { RoleLog } from "../repositories/role-log.repository.js";
import { MemberNotFoundError, OwnRoleError } from "../errors/team.errors.js";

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

  private async setRole(member: TeamMember, role: Role, by: string): Promise<TeamMember> {
    if (member.userId === by) throw new OwnRoleError();
    // Already so, perhaps from a try that stopped before the log was finished: finish it now.
    if (member.role !== role) {
      await this.log.begin({ by, userId: member.userId, from: member.role, to: role });
      await this.connected().setRole(member.userId, role);
    }
    await this.log.finish(member.userId, role);
    return { ...member, role };
  }

  private connected(): TeamDirectory {
    if (!this.directory)
      throw httpErrors.serviceUnavailable("auth_unavailable", "Sign-in isn't configured.");
    return this.directory;
  }
}
