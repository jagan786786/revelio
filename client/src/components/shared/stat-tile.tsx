import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type Tone = "primary" | "success" | "warning" | "danger" | "neutral";

export const toneChip: Record<Tone, string> = {
  primary: "bg-accent text-primary",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-muted text-muted-foreground",
};

type StatTileProps = {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: Tone;
  className?: string;
};

/** One key number with an icon, a label and a short hint: the page's answer at a glance. */
export function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  tone = "primary",
  className,
}: StatTileProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 rounded-xl border bg-card p-3.5 shadow-sm transition-shadow duration-300 hover:shadow-md sm:flex-row sm:items-start sm:gap-3 sm:p-4",
        className,
      )}
    >
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-lg",
          toneChip[tone],
        )}
      >
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-[17px] font-extrabold tabular-nums leading-tight sm:text-xl">
          {value}
        </p>
        {hint && <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

/** Four tiles across on desktop, two on phones. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 [&>*]:min-w-0", className)}>
      {children}
    </div>
  );
}
