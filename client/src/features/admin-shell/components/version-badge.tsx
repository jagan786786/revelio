import { Badge } from "@/components/ui/badge";
import type { VersionState } from "@/services/fairquote";

const STATE = {
  current: { label: "Now", variant: "success" },
  upcoming: { label: "Coming", variant: "info" },
  past: { label: "Ended", variant: "muted" },
  withdrawn: { label: "Withdrawn", variant: "danger" },
} as const satisfies Record<VersionState, { label: string; variant: string }>;

/** Where a dated price or quote stands today. */
export function VersionBadge({ state }: { state: VersionState }) {
  const { label, variant } = STATE[state];
  return <Badge variant={variant}>{label}</Badge>;
}
