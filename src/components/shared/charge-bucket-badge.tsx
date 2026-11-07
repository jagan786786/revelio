import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { ChargeBucket } from "@/services/fairquote";

const bucketBadge: Record<ChargeBucket, { label: string; variant: BadgeProps["variant"] }> = {
  fixed: { label: "Fixed", variant: "success" },
  range: { label: "Market rate", variant: "warning" },
  optional: { label: "Optional", variant: "danger" },
};

export function ChargeBucketBadge({ bucket }: { bucket: ChargeBucket }) {
  const { label, variant } = bucketBadge[bucket];
  return <Badge variant={variant}>{label}</Badge>;
}
