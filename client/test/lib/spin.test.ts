import { describe, expect, it } from "vitest";

import { frameAt, placeSheet } from "@/lib/spin";

describe("turning", () => {
  it("goes round and round, both ways", () => {
    expect([0, 23, 24, 25, 49].map((step) => frameAt(step, 24))).toEqual([0, 23, 0, 1, 1]);
    expect([-1, -24, -25].map((step) => frameAt(step, 24))).toEqual([23, 0, 23]);
  });

  it("moves the large picture so that the one meant is in the window", () => {
    expect(placeSheet(0, 24)).toMatchObject({ width: "400%", height: "600%" });
    expect(placeSheet(0, 24).transform).toBe("translate(-0%, -0%)");
    // The sixth: second row, second column.
    expect(placeSheet(5, 24).transform).toMatch(/^translate\(-25%, -16\.6/);
    expect(placeSheet(23, 24).transform).toMatch(/^translate\(-75%, -83\.3/);
    // Thirteen need a fourth row, though it isn't full.
    expect(placeSheet(12, 13)).toMatchObject({ height: "400%", transform: "translate(-0%, -75%)" });
  });
});
