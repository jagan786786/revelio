import type { Metadata } from "next";
import { Suspense } from "react";

import { SignUpForm } from "@/features/auth/components/sign-up-form";

export const metadata: Metadata = { title: "Create your account" };

export default function Page() {
  // The form reads ?redirect_url, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <SignUpForm />
    </Suspense>
  );
}
