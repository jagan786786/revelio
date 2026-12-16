"use client";

import { useUser } from "@clerk/nextjs";
import { useCallback, useMemo } from "react";

import {
  readPreferences,
  withPreferences,
  type BuyingPreferences,
  type NotificationPreferences,
  type Preferences,
} from "../lib/preferences";

export type Account = {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  imageUrl: string | null;
  createdAt: Date | null;
  /** "google" when the account is linked to Google. */
  providers: string[];
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  /**
   * From Clerk publicMetadata (only the server can set it). Decides what the UI shows; the
   * API checks the role again on every admin request.
   */
  isAdmin: boolean;
  preferences: Preferences;
};

/**
 * The signed-in buyer, from Clerk, in the shape the app uses. Pages read this instead of
 * Clerk directly, so moving profile data to our own API later changes one file.
 */
export function useAccount() {
  const { isLoaded, user } = useUser();

  const account = useMemo<Account | null>(() => {
    if (!user) return null;
    const firstName = user.firstName ?? "";
    const lastName = user.lastName ?? "";
    const email = user.primaryEmailAddress?.emailAddress ?? "";
    return {
      id: user.id,
      firstName,
      lastName,
      fullName: user.fullName ?? ([firstName, lastName].filter(Boolean).join(" ") || email),
      email,
      imageUrl: user.hasImage ? user.imageUrl : null,
      createdAt: user.createdAt ?? null,
      providers: user.externalAccounts.map((external) => external.provider),
      hasPassword: user.passwordEnabled,
      twoFactorEnabled: user.twoFactorEnabled,
      isAdmin: user.publicMetadata.role === "admin",
      preferences: readPreferences(user.unsafeMetadata),
    };
  }, [user]);

  const savePreferences = useCallback(
    async (change: { buying?: BuyingPreferences; notifications?: NotificationPreferences }) => {
      if (!user) throw new Error("Not signed in");
      const current = readPreferences(user.unsafeMetadata);
      await user.update({
        unsafeMetadata: withPreferences(user.unsafeMetadata, { ...current, ...change }),
      });
    },
    [user],
  );

  const saveName = useCallback(
    async (firstName: string, lastName: string) => {
      if (!user) throw new Error("Not signed in");
      await user.update({ firstName, lastName });
    },
    [user],
  );

  return { isLoaded, account, savePreferences, saveName };
}
