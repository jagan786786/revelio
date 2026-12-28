import { CardSkeleton } from "@/components/shared/card-skeleton";

/** At once after a press. Without it the new page would open where the last one was scrolled to. */
export default function Loading() {
  return <CardSkeleton label="Loading the showroom…" />;
}
