"use client";

import { ArrowUpRight, MapPin } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActiveRoute, routes, supportNav, workspaceNav, type NavItem } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { DataSourceBadge } from "./data-source-badge";
import { Logo } from "./logo";

function NavGroup({
  label,
  items,
  pathname,
}: {
  label: string;
  items: NavItem[];
  pathname: string;
}) {
  return (
    <div>
      <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </p>
      <ul className="space-y-0.5">
        {items.map(({ href, label: itemLabel, icon: Icon }) => {
          const active = isActiveRoute(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-accent text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {itemLabel}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Desktop navigation: the buying workflow on top, help and account below. */
export function AppSidebar() {
  const pathname = usePathname() ?? routes.home;

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r bg-card md:flex print:hidden">
      <div className="flex h-16 items-center border-b px-4">
        <Logo />
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-7 overflow-y-auto px-3 py-5">
        <NavGroup label="Buying" items={workspaceNav} pathname={pathname} />
        <NavGroup label="Help" items={supportNav} pathname={pathname} />
      </nav>
      <div className="space-y-3 border-t p-4 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <MapPin className="size-4 text-primary" aria-hidden />
          {siteConfig.region}, {siteConfig.stateCode}
        </p>
        <DataSourceBadge />
        {siteConfig.websiteUrl && (
          <a
            href={siteConfig.websiteUrl}
            className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
          >
            About {siteConfig.name}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
        )}
      </div>
    </aside>
  );
}
