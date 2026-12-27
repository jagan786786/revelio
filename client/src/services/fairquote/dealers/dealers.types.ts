import type { ContactChannel, EnquiryStatus } from "../enquiries/enquiries.types";

export const DEALER_STATUSES = ["pending", "approved", "rejected", "suspended"] as const;
export type DealerStatus = (typeof DEALER_STATUSES)[number];
export type BranchStatus = "pending" | "approved" | "rejected";
export type DealerRole = "owner" | "manager" | "agent";

export type DealerApplicationInput = {
  businessName: string;
  gstin: string;
  contactName: string;
  contactPhone: string;
  evidenceRef: string;
};

export type DealerBranch = {
  id: string;
  showroomId: string;
  showroomName: string;
  area: string;
  brand: string;
  status: BranchStatus;
  reason: string | null;
};
export type Dealership = {
  id: string;
  businessName: string;
  status: DealerStatus;
  reason: string | null;
  createdAt: string;
  branches: DealerBranch[];
};
/** A branch the person works at, and as what. */
export type Workplace = {
  branchId: string;
  showroomId: string;
  showroomName: string;
  area: string;
  brand: string;
  role: DealerRole;
};
export type DealerWorkspace = { dealership: Dealership | null; workplaces: Workplace[] };

export type LinkableShowroom = { id: string; name: string; area: string; brand: string };

export type BranchMember = {
  membershipId: string;
  name: string | null;
  role: DealerRole;
  since: string;
  you: boolean;
};
export type BranchInvitation = {
  id: string;
  name: string | null;
  role: "manager" | "agent";
  expiresAt: string;
};
export type BranchTeam = { members: BranchMember[]; invitations: BranchInvitation[] };
export type Assignee = { membershipId: string; name: string | null } | null;

/** Counts of what began in the period, both days included. */
export type BranchReport = {
  period: { from: string; to: string };
  requests: { received: number; answered: number; chosen: number };
  leads: { received: number; contacted: number; saleReported: number; purchased: number };
  testDrives: { booked: number; done: number };
};

/** An enquiry to the branch. The number isn't in it: asking for it is logged. */
export type Lead = {
  id: string;
  branchId: string;
  variantId: string;
  variantName: string;
  buyerName: string;
  preferredContact: ContactChannel;
  message: string | null;
  status: EnquiryStatus;
  createdAt: string;
  contactedAt: string | null;
  /** `confirmed` and `denied` are the buyer's word. */
  sale: "reported" | "confirmed" | "denied" | null;
  assignedTo: Assignee;
  quoteRequestId: string | null;
};
export type LeadStep = "contacted" | "sold";

/** For those who verify dealers: with the evidence. */
export type DealerApplication = Omit<Dealership, "branches"> & {
  gstin: string | null;
  contactName: string | null;
  contactPhone: string | null;
  evidenceRef: string | null;
  version: number;
  branches: (DealerBranch & { evidenceRef: string | null; version: number })[];
};
export type DealerDecision<T extends string> = {
  decision: T;
  reason: string | null;
  /** Approving: how you checked it, for the activity log. */
  checked: string | null;
  version: number;
};
