import type { ReactNode } from "react";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { WorkFrame } from "@/components/layout/work-frame";

/**
 * Where staff and dealers work: a sidebar and a top bar. Buyers never see it; their pages are a
 * website (app/(app)). `src/proxy.ts` sends anyone without a session to /sign-in first.
 */
export default function WorkLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppSidebar />
      <WorkFrame>{children}</WorkFrame>
    </>
  );
}
