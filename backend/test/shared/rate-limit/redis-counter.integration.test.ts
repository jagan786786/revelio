/** FQ-G05 against a real Redis (TEST_REDIS_URL; CI always has one). */
import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { breakableLine } from "../../../src/shared/testing/breakable-line.js";
import { RedisCounter } from "../../../src/shared/rate-limit/redis-counter.js";

const url = process.env.TEST_REDIS_URL ?? "";

async function counterAt(address: string) {
  const counter = new RedisCounter(address, () => undefined);
  onTestFinished(() => {
    counter.close();
  });
  await vi.waitFor(() => counter.check(), { timeout: 5_000 });
  return counter;
}

describe.skipIf(url === "" && !process.env.CI)("the count in Redis", () => {
  it("two processes at once: every request gets a number of its own", async () => {
    const [one, two] = await Promise.all([counterAt(url), counterAt(url)]);
    const key = randomUUID();
    const counts = await Promise.all(
      Array.from({ length: 200 }, (_, n) => (n % 2 === 0 ? one : two).hit(key, 60_000)),
    );
    expect(counts.map(({ current }) => current).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 200 }, (_, n) => n + 1),
    );
    expect(counts.every(({ ttl }) => ttl > 50_000 && ttl <= 60_000)).toBe(true);
  });

  it("starts again after the window, and not later because somebody kept asking", async () => {
    const counter = await counterAt(url);
    const key = randomUUID();
    await counter.hit(key, 300);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect((await counter.hit(key, 300)).current).toBe(2);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect((await counter.hit(key, 300)).current).toBe(1);
  });

  it("keeps the count over a restart of the API", async () => {
    const key = randomUUID();
    const before = await counterAt(url);
    await before.hit(key, 60_000);
    before.close();
    expect((await (await counterAt(url)).hit(key, 60_000)).current).toBe(2);
  });

  it("says quickly that it can't tell, silent or gone, and works again by itself", async () => {
    const between = await breakableLine(url);
    onTestFinished(between.close);
    const counter = await counterAt(between.url);
    const key = randomUUID();
    await counter.hit(key, 60_000);

    between.state.silent = true;
    let started = Date.now();
    await expect(counter.hit(key, 60_000)).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(1_000);

    between.state.cut = true;
    between.hangUp();
    await new Promise((resolve) => setTimeout(resolve, 50));
    started = Date.now();
    await expect(counter.hit(key, 60_000)).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(1_000);

    Object.assign(between.state, { cut: false, silent: false });
    await vi.waitFor(() => counter.hit(key, 60_000), { timeout: 10_000, interval: 100 });
  });

  it("takes in what it missed, for as long as that counts", async () => {
    const counter = await counterAt(url);
    const key = randomUUID();
    await counter.hit(key, 300);
    const now = await counter.hit(key, 60_000, 40);
    expect(now.current).toBe(42);
    expect(now.ttl).toBeGreaterThan(50_000);
    expect((await counter.hit(key, 60_000)).current).toBe(43);
  });

  it("isn't well when it answers but can't count", async () => {
    const counter = await counterAt(url);
    const admin = new Redis(url);
    // As when it is full, or a copy that may only be read: PING still says PONG.
    await admin.config("SET", "min-replicas-to-write", "1");
    onTestFinished(async () => {
      await admin.config("SET", "min-replicas-to-write", "0");
      admin.disconnect();
    });
    expect(await admin.ping()).toBe("PONG");
    await expect(counter.check()).rejects.toThrow();
    await admin.config("SET", "min-replicas-to-write", "0");
    await counter.check();
  });
});
