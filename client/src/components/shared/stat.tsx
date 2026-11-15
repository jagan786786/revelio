import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type StatProps = {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  size?: "sm" | "lg";
  className?: string;
};

export function Stat({ label, value, note, size = "sm", className }: StatProps) {
  return (
    <div className={className}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1 font-bold tabular-nums tracking-tight",
          size === "lg" ? "text-2xl sm:text-3xl" : "text-lg",
        )}
      >
        {value}
      </p>
      {note}
    </div>
  );
}
