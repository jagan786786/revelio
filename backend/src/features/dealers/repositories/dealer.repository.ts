/** REPOSITORY (interface): dealerships, their branches and people. */
import type { DealerRole } from "../../../shared/domain/dealers.js";
import type {
  Application,
  ApplicationInput,
  BranchDecision,
  BranchReport,
  DealerDecision,
  DealerStatus,
  LinkableShowroom,
  Team,
  Workspace,
} from "../models/dealer.model.js";

export type Decision<T> = {
  decision: T;
  reason: string | null;
  /** Approving: how they checked it. It goes to the activity log. */
  checked: string | null;
  version: number;
  by: string;
};
export type DecisionResult =
  | { outcome: "decided" }
  | { outcome: "not_found" }
  | { outcome: "own" }
  | { outcome: "taken" }
  | { outcome: "conflict"; current: string };

export type NewInvitation = {
  branchId: string;
  name: string;
  role: Exclude<DealerRole, "owner">;
  codeHash: string;
};

export interface DealerRepository {
  /** Null when they have a dealership already. The same key again gives the earlier one. */
  apply(
    userId: string,
    key: string,
    inputHash: string,
    input: ApplicationInput,
  ): Promise<{ id: string; inputHash: string; created: boolean } | null>;
  workspace(userId: string): Promise<Workspace>;
  /** Showrooms that have no dealer yet; null unless they own an approved dealership. */
  findShowrooms(userId: string, search: string): Promise<LinkableShowroom[] | null>;
  /** Null: no such open showroom. */
  requestBranch(userId: string, showroomId: string, evidenceRef: string): Promise<string | null>;

  team(userId: string, branchId: string): Promise<Team>;
  invite(userId: string, invitation: NewInvitation): Promise<{ id: string; expiresAt: string }>;
  withdrawInvitation(userId: string, branchId: string, invitationId: string): Promise<boolean>;
  /** The branch they joined. Throws when the code isn't good. */
  join(userId: string, codeHash: string): Promise<string>;
  /** Takes somebody off a branch: it works from their next request on. */
  removeMember(userId: string, branchId: string, membershipId: string): Promise<boolean>;

  report(userId: string, branchId: string, from: string, to: string): Promise<BranchReport>;

  listApplications(
    status: DealerStatus | null,
    after: string | null,
    limit: number,
  ): Promise<Application[]>;
  decideDealer(dealerId: string, decision: Decision<DealerDecision>): Promise<DecisionResult>;
  decideBranch(branchId: string, decision: Decision<BranchDecision>): Promise<DecisionResult>;
}
