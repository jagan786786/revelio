import type { Count } from "../rate-limit/shared-limits.js";

/** One count for every process that is given it, as Redis is. */
export function fakeRedis() {
  const counts = new Map<string, number>();
  const state = { down: false, asked: 0 };
  const hit = (key: string, windowMs: number, missed: number): Promise<Count> => {
    state.asked += 1;
    if (state.down) return Promise.reject(new Error("no answer"));
    counts.set(key, (counts.get(key) ?? 0) + 1 + missed);
    return Promise.resolve({ current: counts.get(key) ?? 0, ttl: windowMs });
  };
  return { counts, state, counter: { hit } };
}
