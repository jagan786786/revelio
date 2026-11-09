import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const tones = {
  muted: "text-muted-foreground [&_svg]:text-muted-foreground",
  success: "text-muted-foreground [&_svg]:text-success",
  danger: "rounded-md bg-danger-soft p-3 text-danger",
} as const;

type InfoNoteProps = {
  icon: LucideIcon;
  children: ReactNode;
  tone?: keyof typeof tones;
  className?: string;
};

export function InfoNote({ icon: Icon, children, tone = "muted", className }: InfoNoteProps) {
  return (
    <p className={cn("flex items-start gap-2 text-xs leading-5", tones[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
