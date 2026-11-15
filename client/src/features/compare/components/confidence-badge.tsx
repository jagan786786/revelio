import { BadgeCheck, Gauge } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { Showroom } from "@/services/fairquote";

export function ConfidenceBadge({ showroom }: { showroom: Showroom }) {
  if (showroom.confidence === "verified") {
    return (
      <Badge variant="success">
        <BadgeCheck aria-hidden />
        Verified · {showroom.verifiedDaysAgo}d ago
      </Badge>
    );
  }
  return (
    <Badge variant="muted">
      <Gauge aria-hidden />
      Estimated
    </Badge>
  );
}
