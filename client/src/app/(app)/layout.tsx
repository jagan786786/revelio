import type { ReactNode } from "react";

import { AppFrame } from "@/components/layout/app-frame";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";

/**
 * The signed-in app: sidebar, top bar and bottom tabs. `src/proxy.ts` sends anyone without
 * a session to /sign-in before these pages render.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppSidebar />
      <AppFrame>{children}</AppFrame>
      <MobileNav />
    </>
  );
}
