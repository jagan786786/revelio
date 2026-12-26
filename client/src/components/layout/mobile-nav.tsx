"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActiveRoute, mobileNav, routes } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { openMenu, useMenuOpen } from "@/providers/ui-store";

const tabClass =
  "flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-md text-[11px] font-medium outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring";
const iconClass =
  "flex h-7 w-12 max-w-full items-center justify-center rounded-full transition-all duration-300 ease-out";

/** A phone's bottom bar: the four pages used most, and the menu with all the others. */
export function MobileNav() {
  const pathname = usePathname() ?? routes.home;
  const menuOpen = useMenuOpen();

  return (
    <nav
      aria-label="Bottom"
      inert={menuOpen}
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-card/95 px-1 backdrop-blur-md pb-[max(env(safe-area-inset-bottom),0.25rem)] pt-1 shadow-[0_-4px_16px_-12px_var(--color-ink)] md:hidden print:hidden"
    >
      {mobileNav.map(({ href, shortLabel, icon: Icon }) => {
        const active = isActiveRoute(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(tabClass, active ? "text-primary" : "text-muted-foreground")}
          >
            <span
              className={cn(iconClass, active ? "scale-100 bg-accent" : "scale-90 bg-transparent")}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            {shortLabel}
          </Link>
        );
      })}
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={menuOpen}
        aria-controls="app-menu"
        onClick={(event) => openMenu(event.currentTarget)}
        className={cn(tabClass, "text-muted-foreground")}
      >
        <span className={cn(iconClass, "scale-90")}>
          <Menu className="size-5" aria-hidden />
        </span>
        Menu
      </button>
    </nav>
  );
}
