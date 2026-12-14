import type { Metadata } from "next";
import { Suspense } from "react";

import { SessionTasks } from "@/features/auth/components/session-tasks";

export const metadata: Metadata = { title: "One more step" };

export default function Page() {
  // The form reads ?redirect_url, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <SessionTasks />
    </Suspense>
  );
}
