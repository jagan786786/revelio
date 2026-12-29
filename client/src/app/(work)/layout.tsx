import type { ReactNode } from "react";

import { WorkFrame } from "@/components/layout/work-frame";

/**
 * Where staff and dealers work: the website's header, and a list of their pages beside the
 * page. Buyers never see it; theirs are in app/(app). `src/proxy.ts` sends anyone without a session to /sign-in first.
 */
export default function WorkLayout({ children }: { children: ReactNode }) {
  return <WorkFrame>{children}</WorkFrame>;
}
