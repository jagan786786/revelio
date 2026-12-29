import type { ReactNode } from "react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteTabs } from "@/components/layout/site-tabs";

/** The policies: on white paper, inside the website like every other page. */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh min-w-0 flex-1 flex-col bg-card">
      <SiteHeader />
      {children}
      <SiteFooter />
      <SiteTabs />
    </div>
  );
}
