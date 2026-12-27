import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthSkeleton, SignInForm } from "@/features/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function Page() {
  // The form reads ?redirect_url, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={<AuthSkeleton title="Welcome back" fields={2} />}>
      <SignInForm />
    </Suspense>
  );
}
