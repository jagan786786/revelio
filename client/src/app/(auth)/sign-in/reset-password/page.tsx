import type { Metadata } from "next";
import { Suspense } from "react";

import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";

export const metadata: Metadata = { title: "Reset your password" };

export default function Page() {
  // The form reads ?redirect_url, which needs a Suspense boundary to prerender.
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
