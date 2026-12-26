import type { DealerRequest, DealerRole, DealerStatus, Lead } from "@/services/fairquote";

type Shown = { label: string; variant: "success" | "warning" | "danger" | "muted" | "info" };

export const roleLabel: Record<DealerRole, string> = {
  owner: "Owner",
  manager: "Manager",
  agent: "Sales agent",
};
/** Of a dealership or one of its showrooms. */
export const statusBadge: Record<DealerStatus, Shown> = {
  pending: { label: "Being checked", variant: "warning" },
  approved: { label: "Approved", variant: "success" },
  rejected: { label: "Not approved", variant: "danger" },
  suspended: { label: "Suspended", variant: "danger" },
};
export const requestBadge: Record<DealerRequest["state"], Shown> = {
  open: { label: "Open", variant: "info" },
  closed: { label: "Deadline over", variant: "muted" },
  cancelled: { label: "Cancelled", variant: "muted" },
  chosen: { label: "They chose you", variant: "success" },
  not_chosen: { label: "Not chosen", variant: "muted" },
};
export const saleBadge: Record<NonNullable<Lead["sale"]>, Shown> = {
  reported: { label: "Sold, waiting for the buyer", variant: "warning" },
  confirmed: { label: "Buyer confirmed", variant: "success" },
  denied: { label: "Buyer says no", variant: "danger" },
};
