"use client";

import { Briefcase, ArrowUpRight, ChevronDown, Gauge, LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { isActiveRoute, myNav, routes } from "@/config/navigation";
import { siteConfig } from "@/config/site";
import { signInHref, useSignOut } from "@/features/auth";
import { cn } from "@/lib/utils";
import { initialsOf } from "@/features/account";
import { useAccount, usePermissions } from "@/features/account";

const itemClass =
  "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";

/** The avatar in the top bar: who's signed in, settings, and sign out. */
export function UserMenu() {
  const { isLoaded, account } = useAccount();
  const pathname = usePathname() ?? routes.home;
  const { can } = usePermissions();
  const signOut = useSignOut();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (isLoaded && !account) {
    return (
      <Link
        href={signInHref(pathname)}
        className="flex h-9 shrink-0 items-center rounded-md px-2 text-sm font-semibold hover:text-primary sm:px-3"
      >
        Sign in
      </Link>
    );
  }
  if (!account) {
    return <span aria-hidden className="size-9 animate-pulse rounded-full bg-muted" />;
  }
  const { fullName: name, email, imageUrl } = account;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${name}`}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-full border bg-background p-0.5 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:pr-2"
      >
        {imageUrl ? (
          <img src={imageUrl} alt="" className="size-8 rounded-full object-cover" />
        ) : (
          <span className="flex size-8 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {initialsOf(name)}
          </span>
        )}
        <ChevronDown
          className={cn(
            "hidden size-4 text-muted-foreground transition-transform duration-200 sm:block",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-5.5rem)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain origin-top-right rounded-xl border bg-popover p-1.5 shadow-lg duration-150 animate-in fade-in zoom-in-95 motion-reduce:animate-none"
        >
          <div className="px-3 pb-2.5 pt-2">
            <p className="truncate text-sm font-bold">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
          <div className="my-1 h-px bg-border" />
          {/* Everything of the buyer's own. It is here only: no page puts a second menu under the header. */}
          {myNav.map(
            ({ href, label, icon: Icon }) =>
              href !== routes.settings && (
                <Link
                  key={href}
                  role="menuitem"
                  href={href}
                  aria-current={isActiveRoute(pathname, href) ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    itemClass,
                    "aria-[current]:font-semibold aria-[current]:text-primary",
                  )}
                >
                  <Icon className="size-4 text-muted-foreground" aria-hidden />
                  {label}
                </Link>
              ),
          )}
          <div className="my-1 h-px bg-border" />
          {can("overview:read") && (
            <Link
              role="menuitem"
              href={routes.adminHome}
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              <Gauge className="size-4 text-muted-foreground" aria-hidden />
              Admin tools
            </Link>
          )}
          {can("dealer:work") && (
            <Link
              role="menuitem"
              href={routes.dealer}
              onClick={() => setOpen(false)}
              className={itemClass}
            >
              <Briefcase className="size-4 text-muted-foreground" aria-hidden />
              For dealers
            </Link>
          )}
          <Link
            role="menuitem"
            href={routes.settings}
            onClick={() => setOpen(false)}
            className={itemClass}
          >
            <Settings className="size-4 text-muted-foreground" aria-hidden />
            Profile and settings
          </Link>
          {siteConfig.websiteUrl && (
            <a role="menuitem" href={siteConfig.websiteUrl} className={itemClass}>
              <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden />
              {siteConfig.name} website
            </a>
          )}
          <div className="my-1 h-px bg-border" />
          <button
            type="button"
            role="menuitem"
            onClick={() => void signOut()}
            className={cn(
              itemClass,
              "text-danger hover:bg-danger-soft focus-visible:bg-danger-soft",
            )}
          >
            <LogOut className="size-4" aria-hidden />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
