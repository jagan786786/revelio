/**
 * SERVICE: becoming a dealer on FairQuote, and running its branches: apply, link showrooms, let people
 * in and out, read a branch's numbers. An administrator verifies dealers and branches (decide…).
 */
import { createHash, randomBytes } from "node:crypto";
import type { DealerRole } from "../../../shared/domain/dealers.js";
import { RetryKeyReusedError } from "../../../shared/errors/idempotency.js";
import { toPage, type Page } from "../../../shared/http/paging.js";
import { contentHash } from "../../../shared/utils/content-hash.js";
import {
  AlreadyADealerError,
  DealerNotApprovedError,
  DealerNotFoundError,
  DecisionConflictError,
  OwnApplicationError,
  ShowroomTakenError,
} from "../errors/dealer.errors.js";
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
import type {
  DealerRepository,
  Decision,
  DecisionResult,
} from "../repositories/dealer.repository.js";

export const APPLICATION_PAGE_SIZE = 25;

export class DealerService {
  constructor(
    private readonly repository: DealerRepository,
    /** A message to the dealer is waiting in the outbox. */
    private readonly onDecided: () => void = () => undefined,
  ) {}

  async apply(userId: string, key: string, input: ApplicationInput) {
    const inputHash = contentHash(input);
    const stored = await this.repository.apply(userId, key, inputHash, input);
    if (!stored) throw new AlreadyADealerError();
    if (stored.inputHash !== inputHash) throw new RetryKeyReusedError();
    return { id: stored.id, status: "pending" as const, created: stored.created };
  }

  workspace(userId: string): Promise<Workspace> {
    return this.repository.workspace(userId);
  }

  async findShowrooms(userId: string, search: string): Promise<LinkableShowroom[]> {
    const found = await this.repository.findShowrooms(userId, search);
    if (!found) throw new DealerNotApprovedError();
    return found;
  }

  async requestBranch(userId: string, showroomId: string, evidenceRef: string) {
    const id = await this.repository.requestBranch(userId, showroomId, evidenceRef);
    if (id === null) throw new DealerNotFoundError("showroom");
    return { id, status: "pending" as const };
  }

  team(userId: string, branchId: string): Promise<Team> {
    return this.repository.team(userId, branchId);
  }

  /** The code is shown once, to the owner, who passes it on. We keep only its hash. */
  async invite(
    userId: string,
    branchId: string,
    invitation: { name: string; role: Exclude<DealerRole, "owner"> },
  ): Promise<{ id: string; code: string; expiresAt: string }> {
    const code = randomBytes(18).toString("base64url");
    const codeHash = hashOf(code);
    const made = await this.repository.invite(userId, { ...invitation, branchId, codeHash });
    return { ...made, code };
  }

  async withdrawInvitation(userId: string, branchId: string, invitationId: string): Promise<void> {
    if (!(await this.repository.withdrawInvitation(userId, branchId, invitationId))) {
      throw new DealerNotFoundError("invitation");
    }
  }

  async join(userId: string, code: string): Promise<{ branchId: string }> {
    return { branchId: await this.repository.join(userId, hashOf(code)) };
  }

  async removeMember(userId: string, branchId: string, membershipId: string): Promise<void> {
    if (!(await this.repository.removeMember(userId, branchId, membershipId))) {
      throw new DealerNotFoundError("person at this branch");
    }
  }

  async report(
    userId: string,
    branchId: string,
    period: { from: string; to: string },
  ): Promise<{ period: { from: string; to: string } } & BranchReport> {
    const counts = await this.repository.report(userId, branchId, period.from, period.to);
    return { period, ...counts };
  }

  async listApplications(
    status: DealerStatus | null,
    after: string | null,
  ): Promise<Page<Application>> {
    const found = await this.repository.listApplications(status, after, APPLICATION_PAGE_SIZE + 1);
    return toPage(found, APPLICATION_PAGE_SIZE);
  }

  async decideDealer(dealerId: string, decision: Decision<DealerDecision>): Promise<void> {
    this.finish(await this.repository.decideDealer(dealerId, decision), "dealer application");
  }

  async decideBranch(branchId: string, decision: Decision<BranchDecision>): Promise<void> {
    this.finish(await this.repository.decideBranch(branchId, decision), "branch");
  }

  private finish(result: DecisionResult, what: string): void {
    switch (result.outcome) {
      case "decided":
        this.onDecided();
        return;
      case "not_found":
        throw new DealerNotFoundError(what);
      case "own":
        throw new OwnApplicationError();
      case "taken":
        throw new ShowroomTakenError(
          "Another dealer already has this showroom. End that one first.",
        );
      case "conflict":
        throw new DecisionConflictError(result.current);
    }
  }
}

/** A code has 144 random bits, so a plain hash can't be guessed back. */
const hashOf = (code: string) => createHash("sha256").update(code).digest("hex");
