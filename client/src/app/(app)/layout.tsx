import type { ReactNode } from "react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteMain } from "@/components/layout/site-main";
import { SiteTabs } from "@/components/layout/site-tabs";

/**
 * The website: header, page, footer, and a bottom bar on phones. Cars, prices and showrooms are open
 * to everybody; `src/proxy.ts` asks for a sign-in only where something of the buyer's own is kept.
 */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
      <SiteHeader />
      <SiteMain>{children}</SiteMain>
      <SiteFooter />
      <SiteTabs />
    </div>
  );
}
