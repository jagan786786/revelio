/**
 * MODEL: a dealership, the showrooms it runs on FairQuote (its branches) and who works there. Plain
 * data, no I/O. Whether somebody may act for a branch is decided in shared/database/branch-access.ts.
 */
import type { DealerRole } from "../../../shared/domain/dealers.js";

export const DEALER_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;
export type DealerStatus = (typeof DEALER_STATUSES)[number];
export const BRANCH_STATUSES = ["pending", "approved", "rejected"] as const;
export type BranchStatus = (typeof BRANCH_STATUSES)[number];

/** A decision is the status it leads to. */
export const DEALER_DECISIONS = ["approved", "rejected", "suspended"] as const;
export type DealerDecision = (typeof DEALER_DECISIONS)[number];
export const BRANCH_DECISIONS = ["approved", "rejected"] as const;
export type BranchDecision = (typeof BRANCH_DECISIONS)[number];

/** Approving a suspended dealer lets them work again; a rejected one applies again instead. */
export const DEALER_STATUS_BEFORE: Readonly<Record<DealerDecision, readonly DealerStatus[]>> = {
  approved: ["pending", "suspended"],
  rejected: ["pending"],
  suspended: ["approved"],
};
/** Rejecting an approved branch ends it: the showroom isn't theirs any more. */
export const BRANCH_STATUS_BEFORE: Readonly<Record<BranchDecision, readonly BranchStatus[]>> = {
  approved: ["pending"],
  rejected: ["pending", "approved"],
};

export type ApplicationInput = {
  businessName: string;
  gstin: string;
  contactName: string;
  contactPhone: string;
  evidenceRef: string;
};

/** What the dealer sees of it. The evidence stays with those who check it. */
export type Dealership = {
  id: string;
  businessName: string;
  status: DealerStatus;
  reason: string | null;
  createdAt: string;
};

export type Branch = {
  id: string;
  showroomId: string;
  showroomName: string;
  area: string;
  brand: string;
  status: BranchStatus;
  reason: string | null;
};

export type Workplace = {
  branchId: string;
  showroomId: string;
  showroomName: string;
  area: string;
  brand: string;
  role: DealerRole;
};

export type Worker = { userId: string; branchId: string; showroomName: string };

/** GET /v1/dealer: what this person has to do with dealers. */
export type Workspace = {
  /** The one they applied for, with every showroom they asked for. */
  dealership: (Dealership & { branches: Branch[] }) | null;
  /** Where they may work now. */
  workplaces: Workplace[];
};

export type LinkableShowroom = { id: string; name: string; area: string; brand: string };

export type Member = {
  membershipId: string;
  name: string | null;
  role: DealerRole;
  since: string;
  /** The person asking. */
  you: boolean;
};
export type Invitation = {
  id: string;
  name: string | null;
  role: Exclude<DealerRole, "owner">;
  expiresAt: string;
};
export type Team = { members: Member[]; invitations: Invitation[] };

/** What someone who verifies dealers sees: the evidence too. */
export type Application = Dealership & {
  gstin: string | null;
  contactName: string | null;
  contactPhone: string | null;
  evidenceRef: string | null;
  version: number;
  branches: (Branch & { evidenceRef: string | null; version: number })[];
};

/** How long an invitation can be used. */
export const INVITATION_DAYS = 7;

/** Tells the dealer about a decision. `version` tells two decisions apart. */
export const DEALER_DECIDED = "dealer.decided";
export type DealerDecided = { dealerId: string; status: DealerStatus; version: number };
export const BRANCH_DECIDED = "dealer.branch_decided";
export type BranchDecided = { branchId: string; status: BranchStatus; version: number };
/** What the message to them says. */
export type DecisionNews = {
  ownerId: string;
  name: string;
  reason: string | null;
};

/** DL-08: a branch's numbers. Each count is of what BEGAN in the period, so a rate never passes 100%. */
export type BranchReport = {
  requests: { received: number; answered: number; chosen: number };
  leads: { received: number; contacted: number; purchased: number; saleReported: number };
  testDrives: { booked: number; done: number };
};
