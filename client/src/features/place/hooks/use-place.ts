"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";

import { useAccount } from "@/features/account";
import { placeQuery, type Place } from "@/services/fairquote";

/** Where the buyer said they are. */
export function usePlace(): {
  /** False until their account has loaded. */
  isLoaded: boolean;
  /** Null when they haven't chosen a place. */
  pincode: string | null;
  /** Its name and state; undefined while loading, null when the pincode isn't known to us. */
  place: Place | null | undefined;
  choose: (pincode: string) => Promise<void>;
} {
  const { isLoaded, account, savePreferences } = useAccount();
  const buying = account?.preferences.buying;
  const pincode = buying?.pincode ?? null;
  const { data: place } = useQuery(placeQuery(pincode ?? ""));

  const choose = useCallback(
    async (next: string) => {
      if (buying) await savePreferences({ buying: { ...buying, pincode: next } });
    },
    [buying, savePreferences],
  );
  return { isLoaded: isLoaded && account !== null, pincode, place, choose };
}
