"use client";

import { useCallback } from "react";

import { siteConfig } from "@/config/site";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { sessionActions } from "@/providers/session-store";
import { workspaceActions } from "@/providers/workspace-store";

/**
 * Signs the buyer out: forgets their profile, price checks and audited quote on this
 * device, then sends them to the website, where sign-in lives. Without a website URL
 * the app shows its signed-out screen instead.
 */
export function useSignOut() {
  const { clearQuoteCheck } = useQuoteCheck();

  return useCallback(() => {
    clearQuoteCheck();
    workspaceActions.clear();
    sessionActions.signOut();
    if (siteConfig.websiteUrl) window.location.assign(siteConfig.websiteUrl);
  }, [clearQuoteCheck]);
}
