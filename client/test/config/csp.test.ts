import { describe, expect, it } from "vitest";

import { buildCsp, clerkFrontendApiHost } from "@/config/csp";

const key = (host: string) => `pk_test_${Buffer.from(`${host}$`).toString("base64")}`;

describe("clerkFrontendApiHost", () => {
  it("reads the Frontend API host from a publishable key", () => {
    expect(clerkFrontendApiHost(key("happy-cat-12.clerk.accounts.dev"))).toBe(
      "happy-cat-12.clerk.accounts.dev",
    );
  });

  it("rejects anything that isn't a well-formed key", () => {
    expect(clerkFrontendApiHost(undefined)).toBeNull();
    expect(clerkFrontendApiHost("sk_test_abc")).toBeNull();
    expect(
      clerkFrontendApiHost(`pk_live_${Buffer.from("evil.com/x'; $").toString("base64")}`),
    ).toBeNull();
  });
});

describe("buildCsp", () => {
  const directive = (csp: string, name: string) =>
    csp.split("; ").find((part) => part.startsWith(`${name} `)) ?? "";

  it("allows only our own origin, this Clerk instance and our API", () => {
    const csp = buildCsp({
      clerkPublishableKey: key("clerk.fairquote.in"),
      apiUrl: "https://api.fairquote.in/v1",
      isDev: false,
    });
    expect(directive(csp, "script-src")).toContain("https://clerk.fairquote.in");
    expect(directive(csp, "connect-src")).toContain("https://api.fairquote.in");
    expect(directive(csp, "img-src")).toContain("https://api.fairquote.in"); // cars' photos
    expect(directive(csp, "media-src")).toBe("media-src blob:"); // a film for a 360° view
    // Clerk's fraud protection: scripts, frames, and connections on any port.
    expect(directive(csp, "script-src")).toContain("https://*.protect.clerk.com");
    expect(directive(csp, "frame-src")).toContain("https://*.protect.clerk.com");
    expect(directive(csp, "connect-src")).toContain("https://*.protect.clerk.com:*");
    expect(directive(csp, "object-src")).toBe("object-src 'none'");
    expect(directive(csp, "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive(csp, "form-action")).toBe("form-action 'self'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("adds eval only in development", () => {
    expect(directive(buildCsp({ isDev: true }), "script-src")).toContain("'unsafe-eval'");
  });
});
