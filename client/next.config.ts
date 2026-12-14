import type { NextConfig } from "next";

/**
 * Headers on every page. They're browser-side defences that cost nothing:
 * - no framing (stops clickjacking a sign-in or delete button),
 * - no MIME sniffing,
 * - no full URLs (with redirect_url or query data) leaked to other sites as the referrer,
 * - HTTPS only for a year once seen over HTTPS,
 * - no camera, microphone or location unless a page asks for them.
 * A Content-Security-Policy comes next; it needs Clerk's script, frame and API origins for
 * the production instance listed first, so it isn't guessed here.
 */
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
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

export default nextConfig;
