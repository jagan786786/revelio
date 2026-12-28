"use client";

import { useSyncExternalStore } from "react";

import { PINCODE_PATTERN } from "@/services/fairquote";

/**
 * The place somebody chose without signing in. Only the pincode, only in this browser; once they sign
 * in it goes into their account, and leaves here (see `useKeepGuestPlace`).
 */
const KEY = "fairquote:guest-place";
const listeners = new Set<() => void>();
/** Also here, for a browser that doesn't let a site keep anything. */
let chosen: string | null | undefined;

const read = (): string | null => {
  if (chosen === undefined) {
    try {
      const kept = window.localStorage.getItem(KEY);
      chosen = kept !== null && PINCODE_PATTERN.test(kept) ? kept : null;
    } catch {
      chosen = null;
    }
  }
  return chosen;
};

export function setGuestPlace(pincode: string | null): void {
  chosen = pincode;
  try {
    if (pincode === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, pincode);
  } catch {
    // Not kept: it lasts until the page is closed.
  }
  for (const tell of listeners) tell();
}

const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};
export const useGuestPlace = (): string | null => useSyncExternalStore(listen, read, () => null);

/** For tests: as if the page was loaded again. */
export const forgetGuestPlaceForTests = (): void => {
  chosen = undefined;
};
