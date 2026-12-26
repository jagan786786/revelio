import { isLiveApi } from "@/services/fairquote";
import { cn } from "@/lib/utils";

/**
 * Says whether prices come from the FairQuote API or the built-in demo data. `short` is for the top
 * bar: one word on a phone, and on the narrowest only the warning that it's a demo.
 */
export function DataSourceBadge({
  short = false,
  className,
}: {
  short?: boolean;
  className?: string;
}) {
  const live = isLiveApi();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        live ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
        short && live && "max-[359px]:hidden",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", live ? "bg-success" : "bg-warning")}
      />
      <span>
        {live ? "Live" : "Demo"}
        <span className={cn(short && "max-sm:sr-only")}>{live ? " prices" : " data"}</span>
      </span>
    </span>
  );
}
