import { describe, expect, it } from "vitest";
import { look } from "../../../../src/features/wishlist/engine/price-news.js";
import type { PriceMemory } from "../../../../src/features/wishlist/models/wishlist.model.js";

const lakh = (offerId: number, price: number) => ({ offerId, payablePaise: price * 1_00_000_00 });
/** A knows 14 and B 16; C is another showroom's new offer, D the new one of A's showroom. */
const [A14, B16, C15] = [lakh(1, 14), lakh(2, 16), lakh(3, 15)];
const D = 4;
const memory = (over: Partial<PriceMemory> = {}): PriceMemory => ({
  ...{ known: [A14, B16], replacements: [] },
  ...over,
});
const byD = (approved: boolean) => [{ offerId: 1, nextOfferId: D, approved }];

describe("what a look at the offers means", () => {
  it("the first look is where it starts, not news", () => {
    const first = look(memory({ known: null }), [A14, B16]);
    expect(first).toEqual({ lowest: A14, known: [A14, B16], news: null });
  });

  it("a new one below the lowest is news, and only once", () => {
    const thirteen = lakh(5, 13);
    const found = look(memory(), [thirteen, A14, B16]);
    expect(found.news).toEqual({ offer: thirteen, previousPaise: A14.payablePaise });
    expect(look(memory({ known: found.known }), [thirteen, A14, B16]).news).toBeNull();
  });

  it("the lowest was withdrawn: a new one is compared with what was left", () => {
    expect(look(memory(), [C15, B16]).news).toEqual({
      ...{ offer: C15, previousPaise: B16.payablePaise },
    });
    expect(look(memory(), [B16])).toEqual({ lowest: B16, known: [B16], news: null });
    expect(look(memory(), [])).toEqual({ lowest: null, known: [], news: null });
    expect(look(memory({ known: [] }), [C15]).news).toBeNull();
  });
});

describe("a showroom's quote that takes the place of its last one", () => {
  it("is news if it is cheaper than that one", () => {
    const alone = memory({ known: [A14], replacements: byD(true) });
    expect(look(alone, [lakh(D, 13)]).news?.previousPaise).toBe(A14.payablePaise);
  });

  it("isn't if it is dearer, though below the others", () => {
    expect(look(memory({ replacements: byD(true) }), [lakh(D, 15), B16]).news).toBeNull();
  });

  it("says nothing about another showroom's: that is compared with what is left", () => {
    // A went from 14 to 17; C is new at 15. Nobody can have 14 any more.
    const dearer = memory({ replacements: byD(true) });
    expect(look(dearer, [C15, B16, lakh(D, 17)]).news).toEqual({
      ...{ offer: C15, previousPaise: B16.payablePaise },
    });
    // Also when A's own new quote is all there is besides.
    const alone = memory({ known: [A14], replacements: byD(true) });
    expect(look(alone, [C15, lakh(D, 17)]).news?.previousPaise).toBe(17_00_000_00);
    // And while it waits for approval.
    const waiting = memory({ replacements: byD(false) });
    expect(look(waiting, [C15, B16]).news?.previousPaise).toBe(B16.payablePaise);
  });

  it("waits for approval: the last price is remembered for it, and isn't shown as today's", () => {
    const gap = look(memory({ replacements: byD(false) }), [B16]);
    expect(gap).toEqual({ lowest: B16, known: [B16, A14], news: null });
    const after = memory({ known: gap.known, replacements: byD(true) });
    expect(look(after, [lakh(D, 15), B16]).news).toBeNull();
    expect(look(after, [lakh(D, 13), B16]).news?.previousPaise).toBe(A14.payablePaise);
  });

  it("once the buyer heard of another one meanwhile, that is the price to beat", () => {
    const heard = look(memory({ replacements: byD(false) }), [C15, B16]);
    const after = memory({ known: heard.known, replacements: byD(true) });
    expect(look(after, [lakh(D, 14.5), C15, B16]).news?.previousPaise).toBe(C15.payablePaise);
  });

  it("is withdrawn again: the last one coming back isn't news", () => {
    const replaced = look(memory({ replacements: byD(true) }), [lakh(D, 13), B16]);
    expect(look(memory({ known: replaced.known }), [A14, B16]).news).toBeNull();
  });
});
