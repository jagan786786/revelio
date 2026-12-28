"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";

import { useAccount } from "@/features/account";
import { placeQuery, type Place } from "@/services/fairquote";
import { setGuestPlace, useGuestPlace } from "../lib/guest-place";

/** Where the buyer said they are: kept in their account, or in this browser before they sign in. */
export function usePlace(): {
  /** False until we know whether they are signed in. */
  isLoaded: boolean;
  /** Null when they haven't chosen a place. */
  pincode: string | null;
  /** Its name and state; undefined while loading, null when the pincode isn't known to us. */
  place: Place | null | undefined;
  choose: (pincode: string) => Promise<void>;
} {
  const { isLoaded, account, savePreferences } = useAccount();
  const guest = useGuestPlace();
  const buying = account?.preferences.buying;
  const pincode = buying?.pincode ?? guest;
  const { data: place } = useQuery(placeQuery(pincode ?? ""));

  const choose = useCallback(
    async (next: string) => {
      if (buying) await savePreferences({ buying: { ...buying, pincode: next } });
      else setGuestPlace(next);
    },
    [buying, savePreferences],
  );
  return { isLoaded, pincode, place, choose };
}

/**
 * Once they sign in, the place they chose before goes into their account, unless it has one, and leaves
 * this browser: the next person here starts without it. For the website's frame, once.
 */
export function useKeepGuestPlace(): void {
  const { account, savePreferences } = useAccount();
  const guest = useGuestPlace();
  const saving = useRef(false);
  const buying = account?.preferences.buying;

  useEffect(() => {
    if (!buying || guest === null || saving.current) return;
    if (buying.pincode) {
      setGuestPlace(null);
      return;
    }
    saving.current = true;
    savePreferences({ buying: { ...buying, pincode: guest } })
      .then(() => setGuestPlace(null))
      .catch(() => undefined) // It still counts here, and is tried again on the next page load.
      .finally(() => {
        saving.current = false;
      });
  }, [buying, guest, savePreferences]);
}
