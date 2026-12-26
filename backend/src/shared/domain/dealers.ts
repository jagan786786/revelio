/** What someone may do at a dealer's branch, most first: an owner has every branch. */
export const DEALER_ROLES = ["owner", "manager", "agent"] as const;
export type DealerRole = (typeof DEALER_ROLES)[number];

/** Where someone works, as one of their branches sees it. */
export type BranchAccess = {
  membershipId: string;
  role: DealerRole;
  branchId: string;
  dealerId: string;
  showroomId: string;
  showroomName: string;
};
