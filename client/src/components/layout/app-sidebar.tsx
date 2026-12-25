"use client";

import { ArrowUpRight, ChevronsLeft, MapPin } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  adminNav,
  isActiveRoute,
  routes,
  supportNav,
  workspaceNav,
  type NavItem,
} from "@/config/navigation";
import { usePermissions } from "@/features/account";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";
import { isLiveApi, overviewQuery } from "@/services/fairquote";
import { setSidebarCollapsed, useSidebarCollapsed } from "@/providers/ui-store";
import { DataSourceBadge } from "./data-source-badge";

function NavGroup({
  label,
  items,
  pathname,
  collapsed,
  counts = {},
}: {
  label: string;
  items: NavItem[];
  pathname: string;
  collapsed: boolean;
  /** A number to show beside an item (by href), when there is something waiting. */
  counts?: Record<string, number>;
}) {
  return (
    <div>
      <p
        className={cn(
          "h-6 overflow-hidden whitespace-nowrap px-3 text-[11px] font-bold uppercase tracking-[0.1em] text-white/45 transition-opacity duration-200",
          collapsed && "opacity-0",
        )}
      >
        {label}
      </p>
      <ul className="space-y-1">
        {items.map(({ href, label: itemLabel, icon: Icon }) => {
          const active = isActiveRoute(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                title={collapsed ? itemLabel : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors duration-200",
                  "focus-visible:ring-2 focus-visible:ring-white/60",
                  active
                    ? "bg-white/12 text-white"
                    : "text-white/70 hover:bg-white/[0.07] hover:text-white",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-[oklch(0.75_0.13_255)] transition-transform duration-300 ease-out",
                    active ? "scale-y-100" : "scale-y-0",
                  )}
                />
                <Icon
                  className={cn(
                    "size-[18px] shrink-0 transition-transform duration-200 group-hover:scale-110",
                    active && "text-[oklch(0.8_0.11_255)]",
                  )}
                  aria-hidden
                />
                <span
                  className={cn(
                    "overflow-hidden whitespace-nowrap transition-opacity duration-200",
                    collapsed && "opacity-0",
                  )}
                >
                  {itemLabel}
                </span>
                {(counts[href] ?? 0) > 0 && !collapsed && (
                  <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
                    {counts[href]}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Desktop navigation: a dark rail that's always distinct from the page. It collapses to
 * icons, and the content area slides to follow (see the layout's frame).
 */
export function AppSidebar() {
  const pathname = usePathname() ?? routes.home;
  const collapsed = useSidebarCollapsed();
  const { can } = usePermissions();
  const overview = useQuery({ ...overviewQuery(), enabled: isLiveApi() && can("overview:read") });
  const allowedAdminNav = adminNav.filter((item) => !item.permission || can(item.permission));

  return (
    <aside
      aria-label="Sidebar"
      className={cn(
        "fixed inset-y-0 left-0 z-30 hidden flex-col bg-ink text-white shadow-[4px_0_24px_-12px_rgb(16_34_61/0.5)] transition-[width] duration-300 ease-out md:flex print:hidden",
        collapsed ? "w-[4.5rem]" : "w-64",
      )}
    >
      <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-4">
        <Link
          href={routes.home}
          aria-label={`${siteConfig.name} dashboard`}
          className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-black tracking-tight shadow-[inset_0_-2px_0_rgb(0_0_0/0.2)]">
            FQ
          </span>
          <span
            className={cn(
              "font-display whitespace-nowrap text-[15px] uppercase tracking-[0.08em] transition-opacity duration-200",
              collapsed && "opacity-0",
            )}
          >
            {siteConfig.name}
          </span>
        </Link>
      </div>

      <nav
        aria-label="Main"
        className="on-ink flex flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden px-3 py-5"
      >
        <NavGroup label="Buying" items={workspaceNav} pathname={pathname} collapsed={collapsed} />
        {allowedAdminNav.length > 0 && (
          <NavGroup
            label="Admin"
            items={allowedAdminNav}
            counts={{ [routes.adminEnquiries]: overview.data?.newEnquiries.total ?? 0 }}
            pathname={pathname}
            collapsed={collapsed}
          />
        )}
        <NavGroup label="Help" items={supportNav} pathname={pathname} collapsed={collapsed} />
      </nav>

      <div className="shrink-0 border-t border-white/10 p-3">
        <div
          className={cn(
            "overflow-hidden rounded-lg bg-white/[0.06] text-sm transition-[opacity,max-height,margin,padding] duration-300",
            collapsed ? "mb-0 max-h-0 p-0 opacity-0" : "mb-3 max-h-48 space-y-2.5 p-3 opacity-100",
          )}
        >
          <p className="flex items-center gap-2 whitespace-nowrap font-medium">
            <MapPin className="size-4 text-[oklch(0.8_0.11_255)]" aria-hidden />
            {siteConfig.region}, {siteConfig.stateCode}
          </p>
          <DataSourceBadge />
          {siteConfig.websiteUrl && (
            <a
              href={siteConfig.websiteUrl}
              className="flex items-center gap-1 whitespace-nowrap text-white/60 transition-colors hover:text-white"
            >
              About {siteConfig.name}
              <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
          )}
        </div>
        <button
          type="button"
          onClick={() => setSidebarCollapsed(!collapsed)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
          className="flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm text-white/60 outline-none transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <ChevronsLeft
            className={cn(
              "size-[18px] shrink-0 transition-transform duration-300",
              collapsed && "rotate-180",
            )}
            aria-hidden
          />
          <span
            className={cn(
              "whitespace-nowrap transition-opacity duration-200",
              collapsed && "opacity-0",
            )}
          >
            Collapse
          </span>
        </button>
      </div>
    </aside>
  );
}
