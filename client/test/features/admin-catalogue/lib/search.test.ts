import { describe, expect, it } from "vitest";

import { matches } from "@/features/admin-catalogue/lib/search";

describe("matches", () => {
  it("needs every word, in any field and any order", () => {
    expect(matches("miya metro", "Metro Motors", "Miyapur")).toBe(true);
    expect(matches("metro kondapur", "Metro Motors", "Miyapur")).toBe(false);
    expect(matches("  ", "Metro Motors")).toBe(true);
  });
});
