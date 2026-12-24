import { describe, expect, it } from "vitest";
import { cacheControl, PUBLIC_CACHE_SECONDS } from "../../../src/shared/http/cache.js";

describe("cacheControl", () => {
  it("lets browsers and the CDN keep public data for a few minutes", () => {
    expect(cacheControl.public).toBe(
      `public, max-age=${String(PUBLIC_CACHE_SECONDS)}, stale-while-revalidate=60`,
    );
  });

  it("never lets a shared cache store one signed-in user's data", () => {
    expect(cacheControl.private).toBe("private, no-store");
    expect(cacheControl.noStore).toBe("no-store");
  });

  describe("publicFor", () => {
    it("caches for the seconds given", () => {
      expect(cacheControl.publicFor(42)).toBe("public, max-age=42");
    });

    it("drops a fraction of a second rather than rounding it up", () => {
      expect(cacheControl.publicFor(42.9)).toBe("public, max-age=42");
    });

    it.each([0, -1])("stores nothing when the data is already stale (%i)", (seconds) => {
      expect(cacheControl.publicFor(seconds)).toBe("no-store");
    });
  });
});
