"use client";

import { useEffect } from "react";

import { SIGN_BUTTON, SignPage } from "@/components/shared/sign-page";
import { reportError } from "@/lib/report-error";

/** What a route segment shows when it throws. Used by every error.tsx. */
export function ErrorFallback({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
    reportError(error);
  }, [error]);

  return (
    <SignPage
      title="This page didn’t load"
      text="Something went wrong on our side. Try again, or go back home."
    >
      <button type="button" onClick={reset} className={SIGN_BUTTON.main}>
        Try again
      </button>
      {/* A full load, so that whatever broke starts afresh. */}
      <a href="/" className={SIGN_BUTTON.other}>
        Go home
      </a>
    </SignPage>
  );
}
