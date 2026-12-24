import { describe, expect, it } from "vitest";
import { TtlCache } from "../../../src/shared/cache/ttl-cache.js";

function clock(start = 0) {
  let now = start;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe("TtlCache", () => {
  it("loads once and serves the cached value until it expires", async () => {
    const time = clock();
    const cache = new TtlCache<string, number>({ ttlMs: 1_000, maxEntries: 10, now: time.now });
    let loads = 0;
    const load = () => Promise.resolve(++loads);

    await expect(cache.getOrLoad("k", load)).resolves.toBe(1);
    time.advance(999);
    await expect(cache.getOrLoad("k", load)).resolves.toBe(1);
    time.advance(1);
    await expect(cache.getOrLoad("k", load)).resolves.toBe(2);
  });

  it("runs ONE load for many simultaneous callers (single flight)", async () => {
    const cache = new TtlCache<string, string>({ ttlMs: 1_000, maxEntries: 10 });
    let loads = 0;
    let finish: (value: string) => void = () => undefined;
    const load = () => {
      loads += 1;
      return new Promise<string>((resolve) => (finish = resolve));
    };

    const callers = Array.from({ length: 100 }, () => cache.getOrLoad("k", load));
    finish("v");
    await expect(Promise.all(callers)).resolves.toEqual(Array(100).fill("v"));
    expect(loads).toBe(1);
  });

  it("doesn't keep a value `keep` turns down, but waiting callers share its load", async () => {
    const cache = new TtlCache<string, string | null>({
      ttlMs: 1_000,
      maxEntries: 10,
      keep: (value) => value !== null,
    });
    const answers = [null, "added since"];
    let loads = 0;
    const load = () => Promise.resolve(answers[loads++] ?? null);

    await expect(
      Promise.all([cache.getOrLoad("k", load), cache.getOrLoad("k", load)]),
    ).resolves.toEqual([null, null]);
    expect(loads).toBe(1);
    await expect(cache.getOrLoad("k", load)).resolves.toBe("added since");
    await expect(cache.getOrLoad("k", load)).resolves.toBe("added since");
    expect(loads).toBe(2);
  });

  it("doesn't cache failures: the next call tries again", async () => {
    const cache = new TtlCache<string, string>({ ttlMs: 1_000, maxEntries: 10 });
    await expect(cache.getOrLoad("k", () => Promise.reject(new Error("db down")))).rejects.toThrow(
      "db down",
    );
    expect(cache.size).toBe(0);
    await expect(cache.getOrLoad("k", () => Promise.resolve("ok"))).resolves.toBe("ok");
  });

  it("turns a loader that throws synchronously into a rejection", async () => {
    const cache = new TtlCache<string, string>({ ttlMs: 1_000, maxEntries: 10 });
    await expect(
      cache.getOrLoad("k", () => {
        throw new Error("sync");
      }),
    ).rejects.toThrow("sync");
  });

  it("evicts the oldest entry past maxEntries", async () => {
    const cache = new TtlCache<number, number>({ ttlMs: 1_000, maxEntries: 2 });
    let loads = 0;
    const load = (n: number) => () => {
      loads += 1;
      return Promise.resolve(n);
    };
    await cache.getOrLoad(1, load(1));
    await cache.getOrLoad(2, load(2));
    await cache.getOrLoad(3, load(3)); // evicts 1
    expect(cache.size).toBe(2);
    await cache.getOrLoad(1, load(1));
    expect(loads).toBe(4);
  });

  it("freezes cached values so one request can't change another's data", async () => {
    const cache = new TtlCache<string, { rules: number[] }>({ ttlMs: 1_000, maxEntries: 10 });
    const value = await cache.getOrLoad("k", () => Promise.resolve({ rules: [1, 2] }));
    expect(Object.isFrozen(value)).toBe(true);
    expect(Object.isFrozen(value.rules)).toBe(true);
  });
});
