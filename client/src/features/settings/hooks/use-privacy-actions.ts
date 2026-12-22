"use client";

import { useClerk, useReverification, useUser } from "@clerk/nextjs";
import { useState } from "react";
import { toast } from "sonner";

import { authRoutes } from "@/config/clerk";
import { siteConfig } from "@/config/site";
import type { Account } from "@/features/account";
import { setStorageOwner } from "@/lib/user-storage";
import { usePriceHistory } from "@/providers/price-history";
import { useQuoteCheck } from "@/providers/quote-check-provider";
import { useWorkspace } from "@/providers/workspace-store";
import { eraseMyData, exportMyData } from "@/services/fairquote";

function downloadJson(data: unknown, filename: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = Object.assign(document.createElement("a"), { href: url, download: filename });
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * The buyer's data rights (DPDP): a copy of everything, clearing history, deleting the account.
 * Deleting erases what the API holds first (idempotent), then closes the Clerk account, which
 * may ask them to confirm their password; then wipes this browser and signs out.
 */
export function usePrivacyActions(account: Account) {
  const { user } = useUser();
  const { signOut } = useClerk();
  const workspace = useWorkspace();
  const { quoteCheck, clearQuoteCheck } = useQuoteCheck();
  const { history, clear } = usePriceHistory();
  const [busy, setBusy] = useState<"download" | "delete" | null>(null);

  // If Clerk needs a fresh sign-in, it asks, then runs this again: erasing twice is harmless.
  const closeAccount = useReverification(async () => {
    await eraseMyData();
    await user?.delete();
  });

  const download = async () => {
    setBusy("download");
    try {
      const server = await exportMyData();
      downloadJson(
        {
          exportedAt: new Date().toISOString(),
          account,
          server,
          onThisDevice: { workspace, quoteCheck },
        },
        "fairquote-my-data.json",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Your data couldn’t be downloaded.");
    } finally {
      setBusy(null);
    }
  };

  const clearHistory = async () => {
    try {
      await clear();
      toast.success("Price history cleared");
    } catch {
      toast.error("Your history wasn’t cleared. Please try again.");
    }
  };

  const deleteAccount = async () => {
    setBusy("delete");
    try {
      await closeAccount();
      clearQuoteCheck();
      setStorageOwner(null);
      await signOut({ redirectUrl: siteConfig.websiteUrl ?? authRoutes.signUp });
    } catch {
      setBusy(null);
      toast.error("Your account wasn’t deleted. Please try again.");
    }
  };

  return { historyCount: history.length, busy, download, clearHistory, deleteAccount };
}
