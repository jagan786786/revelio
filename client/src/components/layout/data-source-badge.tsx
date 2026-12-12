import { isLiveApi } from "@/services/fairquote";
import { cn } from "@/lib/utils";

/** Says whether prices come from the FairQuote API or the built-in demo data. */
export function DataSourceBadge({ className }: { className?: string }) {
  const live = isLiveApi();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
        live ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", live ? "bg-success" : "bg-warning")}
      />
      {live ? "Live prices" : "Demo data"}
    </span>
  );
}
