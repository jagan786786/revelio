import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthSkeleton, SignUpForm } from "@/features/auth";

export const metadata: Metadata = { title: "Create your account" };

export default function Page() {
  // The form reads ?redirect_url, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<AuthSkeleton title="Create your account" fields={3} />}>
      <SignUpForm />
    </Suspense>
  );
}
