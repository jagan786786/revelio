/** The shared counts in Redis: a number for each caller and limit, which goes away by itself. */
import { Redis } from "ioredis";
import type { Count, SharedCounter } from "./shared-limits.js";

// One step in Redis, so two processes never both read 59. Also gives an end to a count without one.
const HIT = `
  local count = redis.call('INCR', KEYS[1])
  local left = redis.call('PTTL', KEYS[1])
  if left < 0 then
    redis.call('PEXPIRE', KEYS[1], ARGV[1])
    left = tonumber(ARGV[1])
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

  async hit(key: string, windowMs: number): Promise<Count> {
    const [current, ttl] = (await this.redis.eval(HIT, 1, key, windowMs)) as [number, number];
    return { current, ttl };
  }

  async ping(): Promise<void> {
    await this.redis.ping();
  }

  close(): void {
    this.redis.disconnect();
  }
}
