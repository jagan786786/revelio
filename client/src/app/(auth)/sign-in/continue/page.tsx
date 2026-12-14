import type { Metadata } from "next";
import { Suspense } from "react";

import { ContinueSignUpForm } from "@/features/auth/components/continue-sign-up-form";

export const metadata: Metadata = { title: "Finish signing up" };

export default function Page() {
  // The form reads ?redirect_url, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <ContinueSignUpForm />
    </Suspense>
  );
}
