/** The shared counts in Redis: a number for each caller and limit, which goes away by itself. */
import { Redis } from "ioredis";
import type { Count, SharedCounter } from "./shared-limits.js";

// One step in Redis, so two processes never both read 59. Also gives an end to a count without one, and
// keeps what was missed for as long as it counts.
const HIT = `
  local missed = tonumber(ARGV[2])
  local count = redis.call('INCRBY', KEYS[1], 1 + missed)
  local left = redis.call('PTTL', KEYS[1])
  local window = tonumber(ARGV[1])
  if left < 0 or (missed > 0 and left < window) then
    redis.call('PEXPIRE', KEYS[1], window)
    left = window
  end
  return {count, left}`;

/** A request waits this long for its count at most. */
const ANSWER_WITHIN_MS = 250;

export class RedisCounter implements SharedCounter {
  private readonly redis: Redis;

  constructor(url: string, onError: (error: Error) => void) {
    this.redis = new Redis(url, {
      keyPrefix: "fairquote:limit:",
      commandTimeout: ANSWER_WITHIN_MS,
      connectTimeout: 2_000,
      enableOfflineQueue: false, // not connected: say so now, don't keep requests waiting
      maxRetriesPerRequest: 0,
      retryStrategy: (times) => Math.min(times * 200, 5_000), // for ever: Redis comes back
    });
    this.redis.on("error", onError);
  }

  async hit(key: string, windowMs: number, missed = 0): Promise<Count> {
    const [current, ttl] = (await this.redis.eval(
      ...([HIT, 1, key, Math.ceil(windowMs), missed] as const),
    )) as [number, number];
    return { current, ttl };
  }

  /** Does what a request needs: a Redis that is full, or a read-only copy, still answers a PING. */
  async check(): Promise<void> {
    await this.hit("self-check", 1_000);
  }

  close(): void {
    this.redis.disconnect();
  }
}
