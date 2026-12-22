import type { Metadata } from "next";
import { Suspense } from "react";

import { SettingsPage } from "@/features/settings";

export const metadata: Metadata = {
  title: "Settings",
  description: "Your profile, buying preferences, notifications and data.",
};

export default function Page() {
  // The page reads its section from the URL (?tab=…), which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <SettingsPage />
    </Suspense>
  );
}
