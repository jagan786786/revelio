/**
 * REQUEST LIMITS SHARED BY SEVERAL API PROCESSES: one count for each caller, in Redis. Only with
 * REDIS_URL; a single process counts in its own memory and needs none of this.
 *
 * When Redis doesn't answer, nobody waits long and nothing is let through uncounted: this process
 * goes on with its own count, which it keeps all the time. A caller can then make up to
 * (number of processes) × the limit. Routes that have a limit of their own (writes, exports, what is
 * expensive) count each request twice meanwhile. It is a metric, and an alert.
 *
 * When it answers again, what was counted here meanwhile is added to the caller's next request: Redis
 * may have come back empty, and nobody gets a new allowance out of that.
 */
import type { FastifyRateLimitStore, FastifyRateLimitStoreCtor } from "@fastify/rate-limit";

export type Count = { current: number; ttl: number };

/**
 * PORT: one more request of this caller, and `missed` earlier ones that it wasn't told of; those hold for
 * `windowMs` at least. Rejects when it can't tell.
 */
export type SharedCounter = {
  hit(key: string, windowMs: number, missed: number): Promise<Count>;
};

type RouteInfo = { routeInfo?: { method?: string | string[]; url?: string } };

export type SharedLimitsOptions = {
  counter: SharedCounter;
  /** Each request that was counted here because Redis didn't answer. */
  onFallback: (error: unknown) => void;
  now?: () => number;
};

/** After a failure nobody asks Redis for this long, or each request would wait for it in vain. */
export const RETRY_AFTER_MS = 5_000;
/** Callers remembered by this process for each limit. */
const MOST_CALLERS = 10_000;

/** One caller in this process: a fixed window from their first request. */
type Seen = { current: number; endsAt: number; /** Not in the shared count yet. */ missed: number };

/** What this process has seen itself. */
class OwnCounts {
  private readonly seen = new Map<string, Seen>();
  constructor(private readonly now: () => number) {}

  hit(key: string, windowMs: number): Seen {
    const now = this.now();
    const known = this.seen.get(key);
    const entry =
      known && known.endsAt > now ? known : { current: 0, endsAt: now + windowMs, missed: 0 };
    entry.current += 1;
    this.seen.delete(key); // moves it to the end: the first one is the longest unseen
    this.seen.set(key, entry);
    const oldest = this.seen.keys().next();
    if (this.seen.size > MOST_CALLERS && !oldest.done) this.seen.delete(oldest.value);
    return entry;
  }
}

/** The store for @fastify/rate-limit, which makes one for the general limit and a child for each other. */
export function sharedLimits(options: SharedLimitsOptions): FastifyRateLimitStoreCtor {
  const { counter, onFallback, now = Date.now } = options;
  let askAgainAt = 0;

  class SharedStore implements FastifyRateLimitStore {
    private readonly own = new OwnCounts(now);
    private readonly name: string;
    private readonly weight: number;

    constructor(options: { name?: string; weight?: number } = {}) {
      this.name = options.name ?? "all";
      this.weight = options.weight ?? 1;
    }

    incr(
      key: string,
      done: (error: Error | null, result?: Count) => void,
      timeWindow: number,
    ): void {
      void this.count(key, timeWindow).then((count) => {
        done(null, count);
      });
    }

    private async count(key: string, windowMs: number): Promise<Count> {
      const own = this.own.hit(key, windowMs);
      const ttl = own.endsAt - now();
      const { missed } = own;
      if (now() >= askAgainAt) {
        own.missed = 0; // two requests at once must not both add them
        try {
          const window = missed > 0 ? ttl : windowMs;
          return await counter.hit(`${this.name}:${key}`, window, missed);
        } catch (error) {
          own.missed += missed;
          askAgainAt = now() + RETRY_AFTER_MS;
          onFallback(error);
        }
      } else {
        onFallback(null);
      }
      own.missed += 1;
      return { ttl, current: own.current * this.weight };
    }

    child(params: object): SharedStore {
      // The plugin puts the route here; its types leave that out.
      const { method, url } = (params as RouteInfo).routeInfo ?? {};
      // No route: the limit for an address, which holds for all of them together.
      if (url === undefined) return new SharedStore({ name: "address" });
      return new SharedStore({ name: `${String(method)} ${url}`, weight: 2 });
    }
  }
  return SharedStore;
}
