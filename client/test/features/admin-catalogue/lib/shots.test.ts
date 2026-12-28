import { describe, expect, it } from "vitest";

import { coverCrop, inOrder, makeSpin } from "@/features/admin-catalogue/lib/make-spin";
import { guessParts, missingParts } from "@/features/admin-catalogue/lib/shots";

const front = { view: "exterior", part: "front" } as const;

describe("what is still to be photographed", () => {
  it("is every part no photo shows, on its own side", () => {
    expect(missingParts("exterior", [front])).not.toContain("front");
    expect(missingParts("exterior", [front])).toContain("boot");
    expect(missingParts("interior", [front])[0]).toBe("dashboard");
    // "Another part" is never missing.
    expect(missingParts("interior", [])).not.toContain("other");
  });

  it("is what new photos are taken for, until a person says otherwise", () => {
    expect(guessParts("exterior", [front], 2)).toEqual(["corner", "side"]);
    expect(guessParts("exterior", [], 10).slice(-2)).toEqual(["other", "other"]);
  });
});

describe("photos for a 360° view", () => {
  it("are in the order the camera numbered them", () => {
    const files = ["IMG_10.jpg", "IMG_9.jpg", "IMG_1.jpg"].map((name) => ({ name }));
    expect(inOrder(files).map(({ name }) => name)).toEqual([
      "IMG_1.jpg",
      "IMG_9.jpg",
      "IMG_10.jpg",
    ]);
  });

  it("fill their frame from the middle, whatever their shape", () => {
    expect(coverCrop(1600, 1000)).toEqual({ x: 0, y: 0, w: 1600, h: 1000 });
    expect(coverCrop(2000, 1000)).toEqual({ x: 200, y: 0, w: 1600, h: 1000 }); // wide: the sides go
    const upright = coverCrop(1000, 2000);
    expect(upright).toMatchObject({ x: 0, w: 1000 });
    expect(upright.y * 2 + upright.h).toBeCloseTo(2000);
  });

  it("must be enough, and not a mix with a video", async () => {
    const file = (type: string) => new File(["x"], "x", { type });
    await expect(makeSpin(Array(5).fill(file("image/jpeg")))).rejects.toThrow("12 to 36 photos");
    await expect(makeSpin([file("video/mp4"), file("image/jpeg")])).rejects.toThrow("one video");
  });
});
