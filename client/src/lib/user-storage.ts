/**
 * Browser storage that belongs to ONE signed-in user.
 *
 * On a shared computer, whatever one buyer leaves in localStorage or sessionStorage is
 * readable by the next person who opens the browser. So everything the app stores here:
 * - is keyed to the current user ("fq:<user>:<name>"), with nothing stored before sign-in;
 * - is wiped when a DIFFERENT user signs in on this browser, and on sign-out;
 * - never includes credentials (Clerk keeps the session in cookies; API tokens live only in
 *   memory) or contact details (names and phone numbers stay in form state, never stored).
 * The user id itself is not written: keys carry a short one-way fingerprint of it.
 *
 * Every call survives storage being unavailable (private mode, blocked site data): reads
 * return null and writes are skipped; callers keep state in memory.
 */
type Area = "local" | "session";

const PREFIX = "fq:";
const OWNER_KEY = `${PREFIX}owner`;
/** Keys from before storage was per user: they belonged to whoever was signed in. */
const LEGACY_KEYS = ["fairquote:workspace:v1", "fairquote:quote-check"];

let owner: string | null = null;
const ownerListeners = new Set<() => void>();

function area(name: Area): Storage | null {
  try {
    return name === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

/** FNV-1a: a short, stable fingerprint so the raw user id is never written to storage. */
export function fingerprint(userId: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < userId.length; index += 1) {
    hash ^= userId.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function purgeAll(): void {
  for (const name of ["local", "session"] as const) {
    const storage = area(name);
    if (!storage) continue;
    try {
      const doomed: string[] = [];
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (key && (key.startsWith(PREFIX) || LEGACY_KEYS.includes(key))) doomed.push(key);
      }
      for (const key of doomed) storage.removeItem(key);
    } catch {
      // Storage unavailable: nothing to wipe.
    }
  }
}

function readOwnerKey(local: Storage | null): string | null {
  try {
    return local?.getItem(OWNER_KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * Tell storage who is signed in (null when nobody is). Returns true when that wiped the
 * previous user's data, so callers can reset what they hold in memory too.
 */
export function setStorageOwner(userId: string | null): boolean {
  const next = userId === null ? null : fingerprint(userId);
  const local = area("local");
  const previous = readOwnerKey(local);

  const changed = previous !== next;
  if (changed) {
    purgeAll();
    try {
      if (next !== null) local?.setItem(OWNER_KEY, next);
    } catch {
      // Unavailable: data stays in memory only.
    }
  }
  if (owner !== next) {
    owner = next;
    ownerListeners.forEach((listener) => listener());
  }
  return changed;
}

/** Called whenever the owner changes (sign-in, switch, sign-out). */
export function onStorageOwnerChange(listener: () => void): () => void {
  ownerListeners.add(listener);
  return () => ownerListeners.delete(listener);
}

function keyFor(name: string): string | null {
  return owner === null ? null : `${PREFIX}${owner}:${name}`;
}

function store(which: Area) {
  return {
    /** Null when nobody is signed in, nothing is stored, or storage is unavailable. */
    get(name: string): string | null {
      const key = keyFor(name);
      try {
        return key === null ? null : (area(which)?.getItem(key) ?? null);
      } catch {
        return null;
      }
    },
    /** Skipped when nobody is signed in or storage is unavailable. */
    set(name: string, value: string): void {
      const key = keyFor(name);
      if (key === null) return;
      try {
        area(which)?.setItem(key, value);
      } catch {
        // Unavailable or full: the caller keeps the value in memory.
      }
    },
    remove(name: string): void {
      const key = keyFor(name);
      if (key === null) return;
      try {
        area(which)?.removeItem(key);
      } catch {
        // Unavailable: nothing stored.
      }
    },
    /** The full key for `name`, to match storage events from other tabs. */
    keyOf(name: string): string | null {
      return keyFor(name);
    },
  };
}

/** Kept across visits, for this user, until they sign out or someone else signs in. */
export const userLocalStorage = store("local");
/** Kept for this tab only, for this user. */
export const userSessionStorage = store("session");

/** For tests: forget who owns storage in this tab, as a reload would. */
export function resetStorageOwnerForTests(): void {
  owner = null;
}
