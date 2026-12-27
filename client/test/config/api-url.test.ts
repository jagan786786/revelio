import { describe, expect, it, vi } from "vitest";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";

import { resolveApiUrl } from "@/config/api-url";

const resolve = (url: string | undefined, more: { production?: boolean } = {}) =>
  resolveApiUrl({ url, production: more.production ?? true });

describe("resolveApiUrl", () => {
  it("refuses a production build without the API's address", () => {
    for (const missing of [undefined, "", "  "]) {
      expect(() => resolve(missing)).toThrow(/NEXT_PUBLIC_FAIRQUOTE_API_URL is not set/);
    }
  });

  it("uses the API on this computer in development", () => {
    expect(resolve(undefined, { production: false })).toBe("http://localhost:8080");
  });

  it("takes the address without its trailing slash", () => {
    expect(resolve("https://api.example.com/")).toBe("https://api.example.com");
  });

  it("refuses an address that can't work", () => {
    expect(() => resolve("api.example.com")).toThrow(/isn't a web address/);
    expect(() => resolve("http://api.example.com")).toThrow(/has to be https/);
    expect(resolve("http://localhost:8080")).toBe("http://localhost:8080");
    expect(resolve("http://api.test", { production: false })).toBe("http://api.test");
  });

  it("stops the build itself, but not the start of a server that is already built", async () => {
    const { default: config } = await import("../../next.config");
    expect(() => config(PHASE_PRODUCTION_BUILD)).toThrow(/is not set/);
    expect(() => config(PHASE_PRODUCTION_SERVER)).not.toThrow();
  });

  it("replaces the sign-in for browser tests only with an API on this machine", async () => {
    const { default: config } = await import("../../next.config");
    vi.stubEnv("FAIRQUOTE_E2E", "true");
    vi.stubEnv("NEXT_PUBLIC_FAIRQUOTE_API_URL", "https://api.example.com");
    expect(() => config(PHASE_PRODUCTION_BUILD)).toThrow(/only works with a local API/);
    vi.stubEnv("NEXT_PUBLIC_FAIRQUOTE_API_URL", "http://localhost:8099");
    expect(config(PHASE_PRODUCTION_BUILD)).toHaveProperty("turbopack.resolveAlias");
    vi.stubEnv("FAIRQUOTE_E2E", undefined);
    expect(config(PHASE_PRODUCTION_BUILD)).not.toHaveProperty("turbopack");
    vi.unstubAllEnvs();
  });
});
