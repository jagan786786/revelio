/**
 * What a production server must have been told before it starts. Each of these has a default that is
 * right for development and quietly wrong with real buyers: nobody is told of an outage, everyone
 * behind the load balancer counts as one address, numbers are kept for ever by accident.
 */

/** The settings as they were given: an unset one is undefined, not its default. */
export type GivenSettings = Partial<
  Record<
    | "CLERK_SECRET_KEY"
    | "METRICS_TOKEN"
    | "ENQUIRY_KEEP_DAYS"
    | "TRUSTED_PROXY_HOPS"
    | "APP_URL"
    | "ALLOW_INCOMPLETE_SETUP",
    string | number | undefined
  >
> & { CORS_ALLOWED_ORIGINS: string[]; ON_CALL_EMAILS: string[]; DATABASE_URL: string };

/** "yes": start anyway, for trying the production build. Never with real buyers. */
export const INCOMPLETE_ALLOWED = "yes";

const isLocal = (url: string) => /^(localhost|127\.|\[::1\])/.test(new URL(url).host);

/** One line for each setting that is missing, or that can't be right. Empty: ready. */
export function missingForProduction(given: GivenSettings): string[] {
  const checks: [setting: string, ok: boolean, why: string][] = [
    ["CLERK_SECRET_KEY", Boolean(given.CLERK_SECRET_KEY), "without it nobody can sign in"],
    [
      "CLERK_SECRET_KEY",
      !String(given.CLERK_SECRET_KEY ?? "").startsWith("sk_test_"),
      "this is the key of a test instance (sk_test_…)",
    ],
    [
      "CORS_ALLOWED_ORIGINS",
      given.CORS_ALLOWED_ORIGINS.length > 0 &&
        given.CORS_ALLOWED_ORIGINS.every((origin) => origin.startsWith("https://")),
      "the app's address, with https",
    ],
    [
      "APP_URL",
      typeof given.APP_URL === "string" &&
        given.APP_URL.startsWith("https://") &&
        !isLocal(given.APP_URL),
      "the app's address: links in emails lead there",
    ],
    ["METRICS_TOKEN", Boolean(given.METRICS_TOKEN), "without it the API can't be watched"],
    ["ON_CALL_EMAILS", given.ON_CALL_EMAILS.length > 0, "nobody would be told of an outage"],
    [
      "TRUSTED_PROXY_HOPS",
      given.TRUSTED_PROXY_HOPS !== undefined,
      "how many proxies are in front (0 = none): the limits per address depend on it",
    ],
    [
      "ENQUIRY_KEEP_DAYS",
      given.ENQUIRY_KEEP_DAYS !== undefined,
      "how long to keep buyers' numbers (0 = for ever): decide, docs/data-retention.md",
    ],
  ];
  return checks.filter(([, ok]) => !ok).map(([setting, , why]) => `${setting}: ${why}`);
}
