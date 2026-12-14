import type { Metadata } from "next";
import { Suspense } from "react";

import { SsoCallback } from "@/features/auth/components/sso-callback";

export const metadata: Metadata = { title: "Signing you in" };

export default function Page() {
  // The form reads ?redirect_url, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <SsoCallback />
    </Suspense>
  );
}
