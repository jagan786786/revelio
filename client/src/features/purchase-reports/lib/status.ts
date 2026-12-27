import type { PurchaseReportStatus } from "@/services/fairquote";

export const purchaseStatusBadge: Record<
  PurchaseReportStatus,
  { label: string; variant: "muted" | "success" | "warning" }
> = {
  received: { label: "To be checked", variant: "muted" },
  approved: { label: "Counted", variant: "success" },
  rejected: { label: "Not counted", variant: "warning" },
};
