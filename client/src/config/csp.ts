/**
 * Content-Security-Policy for the app: the browser's last line against XSS. Even if an
 * attacker got markup onto a page, the browser would refuse scripts, frames, form targets
 * and connections from anywhere not listed here.
 *
 * Clerk's required sources follow https://clerk.com/docs/guides/secure/best-practices/csp-headers.
 * Origins come from configuration, never guessed:
 * - Clerk's Frontend API host is encoded in the publishable key (pk_test_/pk_live_ + base64
 *   of "host$"), so each Clerk instance gets exactly its own host;
 * - the FairQuote API origin comes from NEXT_PUBLIC_FAIRQUOTE_API_URL.
 *
 * Scripts allow 'unsafe-inline' because Next.js inlines its bootstrap scripts into
 * pre-rendered pages. The strict alternative (a nonce per request) would make every page
 * render on the server per request instead of being served as static HTML; React's own
 * escaping and the absence of raw-HTML sinks (no dangerouslySetInnerHTML) cover that gap.
 */
export type CspOptions = {
  clerkPublishableKey?: string | undefined;
  apiUrl?: string | undefined;
  /** Next.js dev mode needs eval for fast refresh. */
  isDev: boolean;
};

/** The map on the Showrooms page. */
const MAP_TILES = "https://tile.openstreetmap.org";

/** "pk_test_Y2xlcmsuZXhhbXBsZS5jb20k" → "clerk.example.com"; null if the key isn't one. */
export function clerkFrontendApiHost(publishableKey: string | undefined): string | null {
  const match = /^pk_(?:test|live)_([A-Za-z0-9+/=_-]+)$/.exec(publishableKey ?? "");
  if (!match?.[1]) return null;
  const decoded = Buffer.from(match[1], "base64").toString("utf8");
  const host = decoded.endsWith("$") ? decoded.slice(0, -1) : "";
  return /^[a-z0-9.-]+$/i.test(host) ? host : null;
}

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function buildCsp({ clerkPublishableKey, apiUrl, isDev }: CspOptions): string {
  const clerkHost = clerkFrontendApiHost(clerkPublishableKey);
  const clerk = clerkHost ? [`https://${clerkHost}`] : [];
  const api = originOf(apiUrl);
  const captcha = "https://challenges.cloudflare.com"; // Clerk's bot protection
  // Clerk's abuse and fraud protection (device checks); on by default for new instances. Its
  // hosts also serve on ports other than 443, hence ":*" for connections.
  const protect = "https://*.protect.clerk.com";

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      ...(isDev ? ["'unsafe-eval'"] : []),
      ...clerk,
      captcha,
      protect,
    ],
    "connect-src": [
      "'self'",
      ...clerk,
      ...(api ? [api] : []),
      `${protect}:*`,
      "https://clerk-telemetry.com",
    ],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      "https://img.clerk.com",
      MAP_TILES,
      ...(api ? [api] : []),
    ],
    // A film chosen for a 360° view, read in the browser of whoever chose it.
    "media-src": ["blob:"],
    "style-src": ["'self'", "'unsafe-inline'"],
    "font-src": ["'self'", "data:"],
    "frame-src": [captcha, protect, ...clerk],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const policy = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (!isDev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}
