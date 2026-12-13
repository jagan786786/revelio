"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActiveRoute, mobileNav, routes } from "@/config/navigation";
import { cn } from "@/lib/utils";

export function MobileNav() {
  const pathname = usePathname() ?? routes.home;

  return (
    <nav
      aria-label="Bottom"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card/95 px-1 backdrop-blur-md pb-[max(env(safe-area-inset-bottom),0.25rem)] pt-1 shadow-[0_-4px_16px_-12px_var(--color-ink)] md:hidden print:hidden"
    >
      {mobileNav.map(({ href, shortLabel, icon: Icon }) => {
        const active = isActiveRoute(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-14 flex-col items-center justify-center gap-0.5 rounded-md text-[11px] font-medium transition-colors duration-200",
              active ? "text-primary" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full transition-all duration-300 ease-out",
                active ? "scale-100 bg-accent" : "scale-90 bg-transparent",
              )}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            {shortLabel}
          </Link>
        );
      })}
    </nav>
  );
}
