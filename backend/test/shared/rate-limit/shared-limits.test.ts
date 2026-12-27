/** What happens around the shared count: which callers share one, and what a failure does. */
import { describe, expect, it, vi } from "vitest";
import {
  RETRY_AFTER_MS,
  sharedLimits,
  type Count,
} from "../../../src/shared/rate-limit/shared-limits.js";
import { createTestApp, bearer } from "../../../src/testing/test-app.js";

/** One count for every process that is given it, as Redis is. */
function fakeRedis() {
  const counts = new Map<string, number>();
  const state = { down: false, asked: 0 };
  const hit = (key: string, windowMs: number): Promise<Count> => {
    state.asked += 1;
    if (state.down) return Promise.reject(new Error("no answer"));
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return Promise.resolve({ current: counts.get(key) ?? 0, ttl: windowMs });
  };
  return { counts, state, counter: { hit } };
}
const process = (counter: ReturnType<typeof fakeRedis>["counter"], now = () => 0) => {
  const onFallback = vi.fn();
  return { limitStore: sharedLimits({ counter, onFallback, now }), onFallback };
};
const BUDGET = "/v1/budget-matches";

describe("two processes with one count", () => {
  it("give a caller one allowance together, and another caller their own", async () => {
    const redis = fakeRedis();
    const apps = await Promise.all(
      [0, 1].map(() =>
        createTestApp(
          { limitStore: process(redis.counter).limitStore },
          { rateLimitPerMinute: 4, trustedProxyHops: 1 },
        ),
      ),
    );
    const ask = async (n: number, token: string) => {
      const app = apps[n % 2]?.app;
      const reply = await app?.inject({ url: "/v1/variants", headers: bearer(token) });
      return reply?.statusCode;
    };
    const replies = [];
    for (let n = 0; n < 6; n += 1) replies.push(await ask(n, "user-token"));
    expect(replies).toEqual([200, 200, 200, 200, 429, 429]);
    expect(await ask(0, "other-token")).toBe(200);
  });

  it("count an address over everything it asks, and each route's own limit apart", async () => {
    const redis = fakeRedis();
    const { app } = await createTestApp({ limitStore: process(redis.counter).limitStore });
    await app.inject({ url: BUDGET });
    await app.inject({ url: "/v1/variants" });
    const names = [...redis.counts.keys()];
    expect(redis.counts.get("address:127.0.0.1")).toBe(2);
    expect(names).toContain("GET /v1/budget-matches:ip:127.0.0.1");
    expect(names).toContain("all:ip:127.0.0.1");
  });
});

describe("when it doesn't answer", () => {
  it("this process counts on from what it saw, twice for a route with a limit of its own", async () => {
    const redis = fakeRedis();
    const { limitStore, onFallback } = process(redis.counter);
    const { app } = await createTestApp({ limitStore }, { rateLimitPerMinute: 6 });
    const all = async () =>
      (await app.inject({ url: "/v1/variants", headers: bearer("user-token") })).statusCode;
    expect([await all(), await all()]).toEqual([200, 200]);

    redis.state.down = true;
    const during = [];
    for (let n = 0; n < 5; n += 1) during.push(await all());
    expect(during).toEqual([200, 200, 200, 200, 429]); // 2 before and 4 now: six, not six more
    expect(onFallback).toHaveBeenCalled();

    // 30 a minute for each address: 15 while it lasts.
    const budgets = [];
    for (let n = 0; n < 16; n += 1) budgets.push((await app.inject({ url: BUDGET })).statusCode);
    expect(budgets.indexOf(429)).toBe(15);
  });

  it("asks again after a few seconds, not with every request, and then shares again", async () => {
    let now = 0;
    const redis = fakeRedis();
    const { limitStore } = process(redis.counter, () => now);
    const { app } = await createTestApp({ limitStore });
    redis.state.down = true;
    for (let n = 0; n < 20; n += 1) await app.inject({ url: "/v1/variants" });
    expect(redis.state.asked).toBe(1);
    redis.state.down = false;
    now += RETRY_AFTER_MS;
    await app.inject({ url: "/v1/variants" });
    expect(redis.counts.get("address:127.0.0.1")).toBe(1);
  });

  it("says 429 with how long to wait", async () => {
    const redis = fakeRedis();
    redis.state.down = true;
    const { app } = await createTestApp(
      { limitStore: process(redis.counter).limitStore },
      { rateLimitPerIpPerMinute: 1 },
    );
    await app.inject({ url: "/v1/variants" });
    const reply = await app.inject({ url: "/v1/variants" });
    expect(reply.statusCode).toBe(429);
    expect(Number(reply.headers["retry-after"])).toBe(60);
  });
});
