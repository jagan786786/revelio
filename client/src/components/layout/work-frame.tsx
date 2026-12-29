"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { LegalLinks } from "@/components/shared/legal-links";
import { adminNav, routes, workNav } from "@/config/navigation";
import { useKeepPermissionsFresh, usePermissions } from "@/features/account";
import { overviewQuery } from "@/services/fairquote";
import { PageMenu } from "./page-menu";
import { SiteHeader } from "./site-header";

/** Where staff and dealers work: under the website's own header, with the list of their pages. */
export function WorkFrame({ children }: { children: ReactNode }) {
  useKeepPermissionsFresh();
  const pathname = usePathname() ?? routes.home;
  const { can } = usePermissions();
  const overview = useQuery({ ...overviewQuery(), enabled: can("overview:read") });
  const allowed = adminNav.filter(({ permission }) => !permission || can(permission));

  return (
    <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
      <SiteHeader />
      <main id="main" className="flex-1">
        <div className="container-page pb-12 pt-6 sm:pt-10 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-8 print:block">
          <PageMenu
            label={allowed.length > 0 ? "Admin" : "Dealer"}
            items={[...allowed, ...workNav]}
            pathname={pathname}
            counts={{ [routes.adminEnquiries]: overview.data?.newEnquiries.total ?? 0 }}
          />
          <div className="min-w-0">{children}</div>
        </div>
      </main>
      <footer className="border-t bg-card/60 print:hidden">
        <p className="container-page py-4 text-xs text-muted-foreground">
          <LegalLinks className="whitespace-nowrap" />
        </p>
      </footer>
    </div>
  );
}
