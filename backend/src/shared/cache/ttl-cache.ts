/**
 * In-process cache with expiry, a size cap and single-flight loading.
 *
 *   const cache = new TtlCache<string, Location | null>({ ttlMs: 60_000, maxEntries: 5_000 });
 *   const location = await cache.getOrLoad(pincode, () => repository.findLocation(pincode));
 *
 * - Expiry: an entry is reloaded once it is older than `ttlMs`.
 * - Single flight: while a key is loading, every other caller for that key awaits the same
 *   promise, so 100 simultaneous requests for a cold key cause ONE database query, not 100.
 *   (Safe without locks: Node runs this code on one thread, so check-then-set can't race.)
 * - `keep` (optional) decides whether a loaded value stays: return false for "not found" when
 *   the thing may be added at any moment. Callers already waiting still share the one load.
 * - Failures are not cached: a rejected load is forgotten, and the next call tries again.
 * - Size cap: past `maxEntries`, the oldest entry is evicted, so junk keys (random pincodes)
 *   can't grow memory without bound.
 * - Values are frozen, because every request shares them: nobody may mutate a cached rule.
 *
 * The cache lives in one process. Each process (pod, cluster worker) has its own, so data
 * can be up to `ttlMs` stale in each; use it only for data that changes rarely.
 */
export type TtlCacheOptions<V = unknown> = {
  ttlMs: number;
  maxEntries: number;
  keep?: (value: V) => boolean;
  /** Injected for tests. */
  now?: () => number;
};

type Entry<V> = { value: Promise<V>; expiresAt: number };

export class TtlCache<K, V> {
  private readonly entries = new Map<K, Entry<V>>();
  private readonly now: () => number;

  constructor(private readonly options: TtlCacheOptions<V>) {
    this.now = options.now ?? Date.now;
  }

  getOrLoad(key: K, load: () => Promise<V>): Promise<V> {
    const now = this.now();
    const hit = this.entries.get(key);
    if (hit && hit.expiresAt > now) return hit.value;

    const entry: Entry<V> = { value: safely(load), expiresAt: now + this.options.ttlMs };
    // Only if it is still this load's entry.
    const forget = () => {
      if (this.entries.get(key) === entry) this.entries.delete(key);
    };
    entry.value = entry.value.then(
      (value) => {
        if (this.options.keep?.(value) === false) forget();
        return deepFreeze(value);
      },
      (error: unknown) => {
        forget();
        throw error;
      },
    );

    this.entries.delete(key); // re-insert at the end: Map order = age order
    this.entries.set(key, entry);
    this.evictOverflow();
    return entry.value;
  }

  get size(): number {
    return this.entries.size;
  }

  clear(): void {
    this.entries.clear();
  }

  private evictOverflow(): void {
    while (this.entries.size > this.options.maxEntries) {
      const oldest = this.entries.keys().next();
      if (oldest.done === true) return;
      this.entries.delete(oldest.value);
    }
  }
}

/** A loader that throws synchronously becomes a rejected promise, like an async one. */
function safely<V>(load: () => Promise<V>): Promise<V> {
  try {
    return load();
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as object)) deepFreeze(child);
  }
  return value;
}
