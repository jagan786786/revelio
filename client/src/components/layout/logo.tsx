import Link from "next/link";

import { routes } from "@/config/navigation";
import { siteConfig } from "@/config/site";

/** The wordmark is an Indian high-security number plate. */
export function Logo() {
  return (
    <Link
      href={routes.home}
      aria-label={`${siteConfig.name} home`}
      className="inline-flex h-9 shrink-0 items-stretch overflow-hidden rounded-[5px] border-2 border-ink bg-card text-ink shadow-[0_1px_0_var(--color-ink)]"
    >
      <span className="flex w-5 flex-col items-center justify-center gap-0.5 bg-primary text-primary-foreground">
        <span aria-hidden className="size-1.5 rounded-full border border-primary-foreground/80" />
        <span aria-hidden className="text-[6px] font-bold leading-none">
          IND
        </span>
      </span>
      <span className="font-display flex items-center px-2.5 text-[15px] uppercase leading-none tracking-[0.06em]">
        {siteConfig.name}
      </span>
    </Link>
  );
}
