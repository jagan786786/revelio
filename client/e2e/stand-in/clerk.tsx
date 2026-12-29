/**
 * Stands in for @clerk/nextjs in the browser tests, so they need no Clerk account and no network.
 * next.config.ts swaps it in only for a build made with FAIRQUOTE_E2E=true, which it allows only
 * with an API on this machine. Its tokens mean nothing to a real API.
 *
 * Who is signed in is a cookie the test sets (see fixtures.ts): the name of a role.
 */
"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { PLACE_COOKIE, SESSION_COOKIE } from "./session";

const readCookie = (name: string) =>
  document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(`${name}=`))
    ?.split("=")[1] ?? null;
const readRole = () => readCookie(SESSION_COOKIE);

const never = () => () => undefined;
/** undefined while the server's HTML is being taken over, as Clerk does before it has loaded. */
const useRole = () =>
  useSyncExternalStore<string | null | undefined>(never, readRole, () => undefined);

export function ClerkProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export const getToken = () => {
  const role = readRole();
  return Promise.resolve(role && `${role}-token`);
};

export function useAuth() {
  const role = useRole();
  return {
    isLoaded: role !== undefined,
    isSignedIn: Boolean(role),
    userId: role ? `user_${role}` : null,
    sessionId: role ? `sess_${role}` : null,
    sessionClaims: role ? { metadata: { role } } : null,
  };
}

const PERSON = {
  id: "user_e2e",
  firstName: "Asha",
  lastName: "Rao",
  fullName: "Asha Rao",
  primaryEmailAddress: { emailAddress: "asha@example.com" },
  hasImage: false,
  createdAt: null,
  externalAccounts: [],
  passwordEnabled: true,
  twoFactorEnabled: false,
};

/** Saved preferences last until the page is loaded again; the place also after that, in its cookie. */
type Metadata = { preferences?: { buying?: { pincode?: string | null } } };
type Person = typeof PERSON & {
  unsafeMetadata: Metadata;
  update: (change: { unsafeMetadata?: Metadata }) => Promise<void>;
};
let person: Person | null = null;
const listeners = new Set<() => void>();
const update: Person["update"] = ({ unsafeMetadata }) => {
  if (unsafeMetadata) {
    const pincode = unsafeMetadata.preferences?.buying?.pincode;
    if (pincode) document.cookie = `${PLACE_COOKIE}=${pincode}; path=/`;
    person = { ...PERSON, unsafeMetadata, update };
    for (const tell of listeners) tell();
  }
  return Promise.resolve();
};
const readPerson = (): Person => {
  const pincode = readCookie(PLACE_COOKIE);
  const unsafeMetadata = pincode ? { preferences: { buying: { pincode } } } : {};
  person ??= { ...PERSON, unsafeMetadata, update };
  return person;
};
const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};
export function useUser() {
  const role = useRole();
  const user = useSyncExternalStore<Person | null>(listen, readPerson, () => null);
  return { isLoaded: role !== undefined, user: role ? user : null };
}

const nothing = () => ({});
export const useClerk = nothing;
export const useSession = nothing;
/** Enough to show the forms. Nobody signs in through them here: the session is a cookie. */
const form = { errors: { fields: {}, global: null }, fetchStatus: "idle" };
export const useSignIn = () => ({ ...form, signIn: { status: null } });
export const useSignUp = () => ({ ...form, signUp: { status: null } });

const Nothing = () => null;
export const HandleSSOCallback = Nothing;
export const TaskResetPassword = Nothing;
export const TaskSetupMFA = Nothing;
export const UserProfile = Nothing;
