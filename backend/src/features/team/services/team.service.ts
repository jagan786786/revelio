/**
 * SERVICE: who works here and what they may do. Roles live in the sign-in provider (Clerk),
 * the one place the API reads them from, so there is no second list to fall out of step.
 */
import type { Pool } from "pg";
import { recordActivity } from "../../../shared/activity/record-activity.js";
import {
  isStaff,
  type Role,
  type TeamDirectory,
  type TeamMember,
} from "../../../shared/auth/token-verifier.js";
import { withTransaction } from "../../../shared/database/transaction.js";
import { httpErrors } from "../../../shared/errors/http-errors.js";
import { DomainError } from "../../../shared/errors/problem.js";

export class MemberNotFoundError extends DomainError {
  readonly code = "member_not_found";
  readonly status = 404;
  constructor() {
    super("No FairQuote account with that email. Ask them to sign up first, then add them.");
  }
}

/** So nobody locks themselves, or the last admin, out by mistake. */
export class OwnRoleError extends DomainError {
  readonly code = "own_role";
  readonly status = 409;
  constructor() {
    super("You can't change your own role. Ask another admin.");
  }
}

export interface RoleLog {
  roleChanged(change: { by: string; userId: string; from: Role; to: Role }): Promise<void>;
}

/** Ids only: a name or email here would outlive the person's account. */
export class ActivityRoleLog implements RoleLog {
  constructor(private readonly pool: Pool) {}

  roleChanged({ by, userId, from, to }: Parameters<RoleLog["roleChanged"]>[0]): Promise<void> {
    return withTransaction(this.pool, (client) =>
      recordActivity(client, {
        by,
        action: "team_member.role_changed",
        entity: "team_member",
        entityId: userId,
        details: { from, to },
      }),
    );
  }
}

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
    if (member.role === role) return member;
    await this.connected().setRole(member.userId, role);
    await this.log.roleChanged({ by, userId: member.userId, from: member.role, to: role });
    return { ...member, role };
  }

  private connected(): TeamDirectory {
    if (!this.directory)
      throw httpErrors.serviceUnavailable("auth_unavailable", "Sign-in isn't configured.");
    return this.directory;
  }
}
