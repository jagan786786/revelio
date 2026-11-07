import { ShieldCheck } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Small provenance line shown under every number: where it came from and how fresh it is. */
export function SourceNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "mt-1.5 flex items-center gap-1.5 text-[11px] leading-4 text-muted-foreground",
        className,
      )}
    >
      <ShieldCheck className="size-3.5 shrink-0 text-success" aria-hidden />
      {children}
    </p>
  );
}
