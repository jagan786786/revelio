import type { PriceLine, ReportSubject } from "@/services/fairquote";

/** Our own amounts among these lines: what a buyer can say is wrong. */
export const fairAmounts = (lines: PriceLine[]): ReportSubject["amounts"] =>
  lines
    .filter((line) => line.bucket !== "optional")
    .map((line) => ({ code: line.id, label: line.label, amount: line.fairAmount }));
