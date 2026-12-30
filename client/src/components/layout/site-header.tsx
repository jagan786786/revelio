"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { aboutItem, isActiveRoute, routes, siteNav } from "@/config/navigation";
import { NotificationBell } from "@/features/notifications";
import { PlaceLink } from "@/features/place";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { UserMenu } from "./user-menu";

/** The top of every page of the website. On phones the links are in the bottom bar (SiteTabs). */
export function SiteHeader() {
  const pathname = usePathname() ?? routes.home;
  return (
    <header className="sticky top-0 z-30 border-b bg-card print:hidden">
      <div className="container-page flex h-16 items-center gap-3 lg:gap-8">
        <Logo />
        <nav aria-label="Main" className="hidden flex-1 md:block">
          <ul className="flex gap-1 lg:gap-3">
            {[...siteNav, aboutItem].map(({ href, label }) => {
              const active = isActiveRoute(pathname, href);
              return (
                <li key={href} className={href === aboutItem.href ? "max-lg:hidden" : undefined}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-16 items-center border-b-[3px] border-transparent px-2 text-[15px] font-semibold transition-colors duration-200 hover:text-primary focus-visible:outline-offset-[-4px]",
                      active && "border-primary text-primary",
                    )}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-3">
          <PlaceLink className="max-w-[8.5rem] shrink max-[359px]:px-2 sm:max-w-48" />
          <NotificationBell />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
