"use client";

import { useSyncExternalStore } from "react";

import type { OwnerType, PaymentMode } from "@/services/fairquote";

/**
 * The signed-in buyer. Sign-in happens on the FairQuote website, which hands the buyer to
 * the app; until that exists, the app starts with a demo account kept in this browser.
 * Signing out clears it and the app shows the signed-out screen.
 */
export type Profile = {
  name: string;
  email: string;
  phone: string;
  city: string;
};

export type BuyingPreferences = {
  pincode: string;
  ownerType: OwnerType;
  payment: PaymentMode;
  /** Budget for the on-road price, in lakh. Empty when not set. */
  budgetLakh: number | null;
};

export type NotificationPreferences = {
  priceDrops: boolean;
  weeklyDigest: boolean;
  whatsappTips: boolean;
};

export type Session =
  | {
      status: "signed-in";
      profile: Profile;
      buying: BuyingPreferences;
      notifications: NotificationPreferences;
      memberSince: string;
    }
  | { status: "signed-out" };

export type SignedInSession = Extract<Session, { status: "signed-in" }>;

const STORAGE_KEY = "fairquote:session:v1";

export const demoSession: SignedInSession = {
  status: "signed-in",
  profile: { name: "Demo Buyer", email: "buyer@example.com", phone: "", city: "Hyderabad" },
  buying: { pincode: "500084", ownerType: "individual", payment: "loan", budgetLakh: null },
  notifications: { priceDrops: true, weeklyDigest: false, whatsappTips: false },
  memberSince: "2026-12-01",
};

let current: Session | null = null;
const listeners = new Set<() => void>();

function load(): Session {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return demoSession;
    const parsed = JSON.parse(raw) as Session;
    if (parsed.status === "signed-out") return parsed;
    return {
      ...demoSession,
      ...parsed,
      profile: { ...demoSession.profile, ...parsed.profile },
      buying: { ...demoSession.buying, ...parsed.buying },
      notifications: { ...demoSession.notifications, ...parsed.notifications },
    };
  } catch {
    return demoSession;
  }
}

function getSnapshot(): Session {
  current ??= load();
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function save(next: Session) {
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable: the session lasts for this visit.
  }
  listeners.forEach((listener) => listener());
}

function updateSignedIn(change: (session: SignedInSession) => SignedInSession) {
  const session = getSnapshot();
  if (session.status === "signed-in") save(change(session));
}

export const sessionActions = {
  updateProfile: (profile: Profile) => updateSignedIn((s) => ({ ...s, profile })),
  updateBuying: (buying: BuyingPreferences) => updateSignedIn((s) => ({ ...s, buying })),
  updateNotifications: (notifications: NotificationPreferences) =>
    updateSignedIn((s) => ({ ...s, notifications })),
  signOut: () => save({ status: "signed-out" }),
  /** Until the website's sign-in exists: start a fresh demo account. */
  signInDemo: () => save(demoSession),
};

/** The server renders the demo account, so the first paint matches a signed-in buyer. */
export function useSession(): Session {
  return useSyncExternalStore(subscribe, getSnapshot, () => demoSession);
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]?.[0], parts.at(-1)?.[0]] : [parts[0]?.[0]];
  return letters.join("").toUpperCase() || "?";
}

/** For tests: forget the cached session so the next read goes to storage. */
export function resetSessionCache() {
  current = null;
}
