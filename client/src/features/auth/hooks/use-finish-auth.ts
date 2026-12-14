"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

import { authRoutes } from "@/config/clerk";
import { safeRedirectPath } from "@/features/auth/lib/redirect";

type NavigateParams = {
  session: { currentTask?: { key: string } | undefined } | null;
  decorateUrl: (url: string) => string;
};

/** Where the visitor was heading before they were asked to sign in (same site only). */
export function useAfterAuthPath(): string {
  const params = useSearchParams();
  const origin = typeof window === "undefined" ? "http://localhost" : window.location.origin;
  return safeRedirectPath(params.get("redirect_url"), origin);
}

/**
 * The `navigate` callback Clerk calls once a session exists. A session that still owes a
 * step (set up MFA, reset a password) goes to the tasks page first; otherwise the visitor
 * goes where they were heading. `decorateUrl` lets Clerk refresh its cookie on Safari, and
 * can return a full URL, which needs a full page load.
 */
export function useFinishAuth() {
  const router = useRouter();
  const destination = useAfterAuthPath();

  return useCallback(
    ({ session, decorateUrl }: NavigateParams) => {
      const target = session?.currentTask ? authRoutes.tasks : destination;
      const url = decorateUrl(target);
      if (url.startsWith("http")) window.location.href = url;
      else router.push(url);
    },
    [destination, router],
  );
}
