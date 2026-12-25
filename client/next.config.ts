import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

import { resolveApiUrl } from "./src/config/api-url";
import { buildCsp } from "./src/config/csp";

/**
 * Headers on every page. They're browser-side defences that cost nothing:
 * - no framing (stops clickjacking a sign-in or delete button),
 * - no MIME sniffing,
 * - no full URLs (with redirect_url or query data) leaked to other sites as the referrer,
 * - HTTPS only for a year once seen over HTTPS,
 * - no camera or microphone; location only for our own pages, when the buyer asks,
 * - no embedding of our files by other sites (CORP same-origin),
 * - a Content-Security-Policy listing exactly where scripts, frames and connections may come
 *   from (src/config/csp.ts).
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // Other sites can't embed our pages' files (scripts, images, fonts) in theirs.
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value: buildCsp({
      clerkPublishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
      apiUrl: process.env.NEXT_PUBLIC_FAIRQUOTE_API_URL,
      isDev: process.env.NODE_ENV === "development",
    }),
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Profile photos come from Clerk (including Google pictures it proxies).
    remotePatterns: [{ protocol: "https", hostname: "img.clerk.com" }],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // Font files are versioned by name (.vN), so they can be cached forever.
        source: "/fonts/:file*.woff2",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

/** Checked while building only: the address is part of the build, so a server start needs none. */
export default function config(phase: string): NextConfig {
  // `next typegen` (part of `npm run check`) runs in the same phase, but builds nothing.
  if (phase === PHASE_PRODUCTION_BUILD && !process.argv.includes("typegen")) {
    resolveApiUrl({
      url: process.env.NEXT_PUBLIC_FAIRQUOTE_API_URL,
      demo: process.env.NEXT_PUBLIC_FAIRQUOTE_DEMO,
      production: true,
    });
  }
  return process.env.FAIRQUOTE_E2E === "true" ? forBrowserTests(nextConfig) : nextConfig;
}

/** The app as the browser tests need it (playwright.config.ts): a stand-in for the sign-in. */
function forBrowserTests(base: NextConfig): NextConfig {
  const api = process.env.NEXT_PUBLIC_FAIRQUOTE_API_URL ?? "";
  if (!URL.canParse(api) || new URL(api).hostname !== "localhost") {
    throw new Error("FAIRQUOTE_E2E replaces the sign-in, so it only works with a local API.");
  }
  return {
    ...base,
    // Its own folder, so `next start` can never serve this build by mistake.
    distDir: ".next/e2e",
    typescript: { tsconfigPath: "e2e/tsconfig.json" },
    turbopack: {
      resolveAlias: {
        "@clerk/nextjs": "./e2e/stand-in/clerk.tsx",
        "@clerk/nextjs/server": "./e2e/stand-in/clerk-server.ts",
      },
    },
  };
}
