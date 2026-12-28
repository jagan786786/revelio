import { describe, expect, it } from "vitest";
import { jpegSize } from "../../../../src/features/catalogue/engine/jpeg.js";
import { emptyJpeg } from "../../../../src/features/catalogue/testing/jpeg.js";

describe("the size of a JPEG", () => {
  it("is read from its bytes", () => {
    expect(jpegSize(emptyJpeg(1200, 800))).toEqual({ width: 1200, height: 800 });
  });
  it.each([
    ["nothing", Buffer.alloc(0)],
    ["a PNG", Buffer.from("89504e470d0a1a0a0000000d49484452000004b000000320", "hex")],
    ["a web page", Buffer.from("<!doctype html><script>alert(1)</script>")],
    ["one cut off before its size", emptyJpeg(1200, 800).subarray(0, 12)],
    ["one without a size", Buffer.from("ffd8ffd9000000000000000000", "hex")],
    ["a part with no length", Buffer.from("ffd8ffe00000ffc0000b080320", "hex")],
    ["no width", emptyJpeg(0, 800)],
  ])("%s isn't one", (_what, bytes) => {
    expect(jpegSize(bytes)).toBeNull();
  });
});
