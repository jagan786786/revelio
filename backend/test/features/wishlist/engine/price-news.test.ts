import { describe, expect, it } from "vitest";
import { look } from "../../../../src/features/wishlist/engine/price-news.js";
import type { PriceMemory } from "../../../../src/features/wishlist/models/wishlist.model.js";

const lakh = (offerId: number, price: number) => ({ offerId, payablePaise: price * 1_00_000_00 });
const [A14, B16, C15] = [lakh(1, 14), lakh(2, 16), lakh(3, 15)];
const memory = (over: Partial<PriceMemory> = {}): PriceMemory => ({
  ...{ lowest: A14, seen: [1, 2], replacement: "none" },
  ...over,
});

describe("what a look at the offers means", () => {
  it("the first look is where it starts, not news", () => {
    const first = look(memory({ lowest: null, seen: null }), [A14, B16]);
    expect(first).toEqual({ lowest: A14, seen: [1, 2], news: null });
  });

  it("a new one below the lowest is news, and only once", () => {
    const thirteen = lakh(4, 13);
    const found = look(memory(), [thirteen, A14, B16]);
    expect(found.news).toEqual({ offer: thirteen, previousPaise: A14.payablePaise });
    const again = look(memory({ lowest: found.lowest, seen: found.seen }), [thirteen, A14, B16]);
    expect(again.news).toBeNull();
  });

  it("the lowest was withdrawn: a new one is compared with what was left", () => {
    expect(look(memory(), [C15, B16]).news).toEqual({
      ...{ offer: C15, previousPaise: B16.payablePaise },
    });
  });

  it("the lowest was withdrawn and nothing came: the next one isn't news", () => {
    expect(look(memory(), [B16])).toEqual({ lowest: B16, seen: [2], news: null });
    expect(look(memory(), [])).toEqual({ lowest: null, seen: [], news: null });
  });

  it("nothing to compare with: no news", () => {
    expect(look(memory({ lowest: null, seen: [] }), [C15]).news).toBeNull();
  });

  it("a showroom's own new quote is compared with the one it replaces", () => {
    const replaced = memory({ lowest: B16, seen: [2], replacement: "approved" });
    expect(look(replaced, [C15]).news?.previousPaise).toBe(B16.payablePaise);
    // Dearer than before, though below the others: not a lower price.
    const dearer = memory({ replacement: "approved" });
    expect(look(dearer, [C15, B16])).toMatchObject({ lowest: C15, news: null });
  });

  it("while that new quote waits for approval, the old price stays the one to beat", () => {
    const waiting = memory({ replacement: "waiting" });
    expect(look(waiting, [B16])).toEqual({ lowest: A14, seen: [2], news: null });
    expect(look(waiting, [lakh(4, 13), B16]).news?.previousPaise).toBe(A14.payablePaise);
  });
});
