"use client";

import { useClerk } from "@clerk/nextjs";
import { useCallback } from "react";

import { authRoutes } from "@/config/clerk";
import { siteConfig } from "@/config/site";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { workspaceActions } from "@/providers/workspace-store";

/**
 * Signs out of this device: Clerk ends the session (its cookie is cleared and the session is
 * revoked, so any token already issued stops working within a minute), then the price
 * checks and audited quote kept in this browser are forgotten. The buyer lands on the
 * website, or on sign-in when no website URL is set.
 */
export function useSignOut() {
  const { signOut } = useClerk();
  const { clearQuoteCheck } = useQuoteCheck();

  return useCallback(async () => {
    clearQuoteCheck();
    workspaceActions.clear();
    await signOut({ redirectUrl: siteConfig.websiteUrl ?? authRoutes.signIn });
  }, [clearQuoteCheck, signOut]);
}
