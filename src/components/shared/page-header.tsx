import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
};

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "mb-8 flex flex-col justify-between gap-4 sm:mb-10 sm:flex-row sm:items-end",
        className,
      )}
    >
      <div className="max-w-2xl">
        <h1 className="font-display text-balance text-3xl leading-[1.05] sm:text-4xl">{title}</h1>
        {description && (
          <p className="mt-3 max-w-xl text-pretty text-base leading-7 text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}
