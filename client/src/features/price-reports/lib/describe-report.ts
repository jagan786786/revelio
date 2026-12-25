import type { PriceReport, ReportStatus } from "@/services/fairquote";

export const statusBadge: Record<
  ReportStatus,
  { label: string; variant: "muted" | "info" | "success" | "warning" }
> = {
  received: { label: "Received", variant: "muted" },
  in_review: { label: "Being checked", variant: "info" },
  corrected: { label: "Corrected", variant: "success" },
  not_changed: { label: "Checked, not changed", variant: "warning" },
};

const NAMES: Record<string, string> = {
  total: "On-road total",
  hsrp: "Number plate",
  tcs: "Tax collected at source",
};

/** "road_tax" → "Road tax" */
export function chargeName({ code }: Pick<PriceReport, "code">): string {
  const words = code.replaceAll("_", " ");
  return NAMES[code] ?? words.charAt(0).toUpperCase() + words.slice(1);
}
