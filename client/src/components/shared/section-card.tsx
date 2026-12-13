import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { toneChip, type Tone } from "./stat-tile";

type SectionCardProps = {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  /** Right side of the header: a badge, a total or a link. */
  aside?: ReactNode;
  tone?: Tone;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
};

/**
 * A titled block of the page. The header (icon, title, one-line description) is separated
 * from the content by a rule, so every section reads as "this is X" before its details.
 */
export function SectionCard({
  icon: Icon,
  title,
  description,
  aside,
  tone = "primary",
  children,
  className,
  bodyClassName,
  id,
}: SectionCardProps) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn("overflow-hidden rounded-xl border bg-card shadow-sm", className)}
    >
      <header className="flex items-start justify-between gap-3 border-b bg-muted/30 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          {Icon && (
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                toneChip[tone],
              )}
            >
              <Icon className="size-[18px]" aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <h2 id={headingId} className="font-bold leading-tight">
              {title}
            </h2>
            {description && (
              <p className="mt-0.5 text-sm leading-5 text-muted-foreground">{description}</p>
            )}
          </div>
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </header>
      <div className={cn("px-5 py-4 sm:px-6", bodyClassName)}>{children}</div>
    </section>
  );
}
