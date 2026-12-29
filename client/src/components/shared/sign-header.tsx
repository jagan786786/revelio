import type { ReactNode } from "react";

import { PageGuide } from "@/components/shared/page-guide";

/** The top of a page for looking around: its title on the sign's green, and what one can do beside it. */
export function SignHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="group mb-6">
      <div className="sign-band flex flex-wrap items-end justify-between gap-x-8 gap-y-5 py-8 group-first:-mt-6 sm:py-12 sm:group-first:-mt-10">
        <div className="min-w-0 flex-[1_1_20rem]">
          <h1 className="font-display text-balance text-[1.9rem] leading-[1.06] sm:text-[2.9rem]">
            {title}
          </h1>
          {description && (
            <p className="mt-2.5 max-w-[60ch] text-pretty text-white/90 sm:text-lg">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex max-w-full flex-wrap gap-2 text-foreground">{actions}</div>
        )}
      </div>
      <PageGuide className="pt-5" />
    </header>
  );
}
