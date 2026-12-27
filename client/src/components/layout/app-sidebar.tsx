"use client";

import { ArrowUpRight, ChevronsLeft, MapPin, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useRef, type MouseEvent } from "react";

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
import {
  closeMenu,
  openMenu,
  setSidebarCollapsed,
  useSidebarCollapsed,
} from "@/providers/ui-store";
import { DataSourceBadge } from "./data-source-badge";
import { IntentLink } from "./intent-link";
import { useMenu } from "./use-menu";

/**
 * Classes for text that hides when only the icons show: below 1280 px (`xl`) unless the menu is
 * open, and from there on when the reader collapsed the sidebar. CSS decides which width it is, so
 * the first paint is already right.
 */
const textClass = (menuOpen: boolean, collapsed: boolean) =>
  cn(!menuOpen && "max-xl:opacity-0", collapsed && "xl:opacity-0");

function NavGroup({
  label,
  items,
  pathname,
  hidden,
  counts = {},
}: {
  label: string;
  items: NavItem[];
  pathname: string;
  /** textClass(): how the words hide when only icons show. */
  hidden: string;
  /** A number to show beside an item (by href), when there is something waiting. */
  counts?: Record<string, number>;
}) {
  return (
    <div>
      <p
        className={cn(
          "h-6 overflow-hidden whitespace-nowrap px-3 text-[11px] font-bold uppercase tracking-[0.1em] text-white/45 transition-opacity duration-200",
          hidden,
        )}
      >
        {label}
      </p>
      <ul className="space-y-1">
        {items.map(({ href, label: itemLabel, icon: Icon }) => {
          const active = isActiveRoute(pathname, href);
          return (
            <li key={href}>
              <IntentLink
                href={href}
                onClick={closeMenu} // also for the page they are on
                title={itemLabel}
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
                    hidden,
                  )}
                >
                  {itemLabel}
                </span>
                {(counts[href] ?? 0) > 0 && (
                  <span
                    className={cn(
                      "ml-auto rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-white",
                      hidden,
                    )}
                  >
                    {counts[href]}
                  </span>
                )}
              </IntentLink>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * The way to every page: a dark rail that's always distinct from the page.
 *
 * - 1280 px and wider: open, or collapsed to icons by choice; the page moves over to make room.
 * - Tablets and small laptops: icons, so the page keeps its width. Opened, it lies over the page.
 * - Phone: hidden until the bottom bar's Menu button opens it, over the page too.
 */
export function AppSidebar() {
  const pathname = usePathname() ?? routes.home;
  const collapsed = useSidebarCollapsed();
  const ref = useRef<HTMLElement>(null);
  const menuOpen = useMenu(ref, pathname);
  const hidden = textClass(menuOpen, collapsed);
  const { can } = usePermissions();
  const overview = useQuery({ ...overviewQuery(), enabled: isLiveApi() && can("overview:read") });
  const allowedAdminNav = adminNav.filter((item) => !item.permission || can(item.permission));

  return (
    <>
      {menuOpen && (
        <div
          aria-hidden
          onClick={closeMenu}
          className="fixed inset-0 z-40 bg-ink/50 duration-200 animate-in fade-in motion-reduce:animate-none xl:hidden print:hidden"
        />
      )}
      <aside
        ref={ref}
        id="app-menu"
        aria-label="Sidebar"
        tabIndex={-1}
        className={cn(
          "fixed inset-y-0 left-0 flex flex-col bg-ink text-white shadow-[4px_0_24px_-12px_rgb(16_34_61/0.5)] outline-none transition-[width,translate,visibility] duration-300 ease-out motion-reduce:transition-none xl:z-30 print:hidden",
          menuOpen
            ? "z-50 w-72 max-w-[85vw]"
            : "z-30 w-72 max-w-[85vw] max-md:invisible max-md:-translate-x-full md:w-[4.5rem]",
          collapsed ? "xl:w-[4.5rem]" : "xl:w-64",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4">
          <IntentLink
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
                hidden,
              )}
            >
              {siteConfig.name}
            </span>
          </IntentLink>
          {menuOpen && (
            <button
              type="button"
              onClick={closeMenu}
              aria-label="Close menu"
              className="flex size-10 shrink-0 items-center justify-center rounded-lg text-white/70 outline-none transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 xl:hidden"
            >
              <X className="size-5" aria-hidden />
            </button>
          )}
        </div>

        <nav
          aria-label="Main"
          className="on-ink flex flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden overscroll-contain px-3 py-5"
        >
          <NavGroup label="Buying" items={workspaceNav} pathname={pathname} hidden={hidden} />
          {allowedAdminNav.length > 0 && (
            <NavGroup
              label="Admin"
              items={allowedAdminNav}
              counts={{ [routes.adminEnquiries]: overview.data?.newEnquiries.total ?? 0 }}
              pathname={pathname}
              hidden={hidden}
            />
          )}
          <NavGroup label="Help" items={supportNav} pathname={pathname} hidden={hidden} />
        </nav>

        <div className="shrink-0 border-t border-white/10 p-3">
          <div
            className={cn(
              "mb-3 max-h-48 space-y-2.5 overflow-hidden rounded-lg bg-white/[0.06] p-3 text-sm transition-[opacity,max-height,margin,padding] duration-300 [@media(max-height:600px)]:hidden",
              !menuOpen && "max-xl:mb-0 max-xl:max-h-0 max-xl:p-0 max-xl:opacity-0",
              collapsed && "xl:mb-0 xl:max-h-0 xl:p-0 xl:opacity-0",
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
          <RailToggle
            className="xl:hidden"
            folded={!menuOpen}
            label={menuOpen ? "Close menu" : "Open menu"}
            onClick={(event) => (menuOpen ? closeMenu() : openMenu(event.currentTarget))}
          />
          <RailToggle
            className="max-xl:hidden"
            folded={collapsed}
            label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed(!collapsed)}
          />
        </div>
      </aside>
    </>
  );
}

/** The button at the bottom of the rail that opens it or folds it to icons. */
function RailToggle({
  label,
  folded,
  onClick,
  className,
}: {
  label: string;
  folded: boolean;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  className: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={!folded}
      className={cn(
        "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-white/60 outline-none transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:ring-2 focus-visible:ring-white/60",
        className,
      )}
    >
      <ChevronsLeft
        className={cn(
          "size-[18px] shrink-0 transition-transform duration-300",
          folded && "rotate-180",
        )}
        aria-hidden
      />
      <span
        className={cn("whitespace-nowrap transition-opacity duration-200", folded && "opacity-0")}
      >
        Collapse
      </span>
    </button>
  );
}
