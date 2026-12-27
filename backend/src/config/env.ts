/**
 * Configuration comes only from environment variables, validated once at startup. A typo
 * fails the boot with a clear message instead of surfacing later as odd behaviour.
 */
import { isIP } from "node:net";
import { z } from "zod";
import { INCOMPLETE_ALLOWED, missingForProduction } from "./production.js";
import type { Sender } from "../shared/email/brevo-email-sender.js";

/**
 * A site as browsers name it: they send "https://app.in", never "https://App.in:443/". It is compared
 * letter by letter, so the slash of a copied address would have locked our own app out.
 */
const origin = z.string().transform((text, context) => {
  const url = URL.canParse(text) ? new URL(text) : null;
  const isSite =
    url !== null &&
    /^https?:$/.test(url.protocol) &&
    !url.hostname.includes("*") &&
    `${url.pathname}${url.search}${url.hash}${url.username}` === "/";
  if (isSite) return url.origin;
  context.addIssue(`must be a site like https://app.example.com, without a path: "${text}"`);
  return z.NEVER;
});

const commaSeparated = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  );

/** "203.0.113.0/24" or "2001:db8::/32": an address and a prefix length that fits it. */
function isCidr(value: string): boolean {
  const [address = "", prefix = ""] = value.split("/");
  const family = isIP(address);
  const bits = Number(prefix);
  return family !== 0 && /^\d+$/.test(prefix) && bits <= (family === 4 ? 32 : 128);
}

const optionalSecret = z
  .string()
  .optional()
  .transform((value) => (value === undefined || value.trim() === "" ? undefined : value.trim()));

/** "FairQuote <hello@fairquote.in>", or the address alone. */
const sender = z.string().transform((value, context) => {
  const [, name, address] = /^(.*?)\s*<([^<>]+)>$/.exec(value) ?? [null, "", value];
  const email = z.email().safeParse(address);
  if (email.success) return { ...(name && { name }), email: email.data };
  context.addIssue({ code: "custom", message: 'must be "Name <address>" or an address' });
  return z.NEVER;
});

/** For a number whose absence means something: `X=` in a file is absent too, not 0. */
const unsetIsUndefined = <T extends z.ZodType>(type: T) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    type.optional(),
  );

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8080),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),

  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  // Connections THIS process may open. Every process (pod, container, cluster worker) has
  // its own pool, so keep  instances × DATABASE_POOL_MAX  below Postgres max_connections.
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),

  // How long each process remembers which RTO and state a pincode is in. 0 = look it up
  // every time.
  FAIR_PRICE_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(3_600).default(60),

  // Optional: admin endpoints only from these networks (comma-separated CIDRs, e.g. an
  // office or VPN range "203.0.113.0/24,10.8.0.0/16"). Empty = from anywhere.
  ADMIN_ALLOWED_CIDRS: commaSeparated.pipe(
    z.array(z.string().refine(isCidr, "must be CIDR ranges like 203.0.113.0/24")),
  ),

  // A showroom's quote is marked old for admins after this many days, and hidden from buyers
  // after the second number.
  QUOTE_OLD_AFTER_DAYS: z.coerce.number().int().min(1).max(365).default(15),
  QUOTE_HIDDEN_AFTER_DAYS: z.coerce.number().int().min(1).max(3_650).default(45),

  // Market figures. A month is shown from this many independent showrooms on; a dealer's accuracy
  // from this many matched purchases on. Below three, people could work out who is behind a figure.
  MARKET_MIN_SHOWROOMS: z.coerce.number().int().min(5).max(100).default(5),
  MARKET_MIN_PURCHASES: z.coerce.number().int().min(10).max(1_000).default(10),
  // A price this many percent above or below the usual one goes to a reviewer.
  MARKET_UNUSUAL_PERCENT: z.coerce.number().min(1).max(100).default(15),

  CORS_ALLOWED_ORIGINS: commaSeparated.pipe(z.array(origin)),
  TRUSTED_PROXY_HOPS: unsetIsUndefined(z.coerce.number().int().min(0).max(5)),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).max(10_000).default(60),
  // Optional: several API processes count requests together. Unset = each counts its own.
  REDIS_URL: optionalSecret.pipe(
    z
      .string()
      .regex(/^rediss?:\/\/\S+$/, "must be redis://… or rediss://…")
      .optional(),
  ),
  // "off": this API delivers no stored events and runs no regular jobs; worker.ts does.
  BACKGROUND_JOBS: z.enum(["on", "off"]).default("on"),
  RATE_LIMIT_PER_IP_PER_MINUTE: z.coerce.number().int().min(1).max(100_000).default(600),

  // Days a CLOSED enquiry keeps the buyer's name, number and message. 0 = for ever.
  ENQUIRY_KEEP_DAYS: unsetIsUndefined(z.coerce.number().int().min(0).max(3_650)),

  // "required": nobody approves a quote, or confirms a showroom's email address or WhatsApp number,
  // that they entered themselves. "off" only while one person does everything.
  SECOND_PERSON: z.enum(["required", "off"]).default("required"),

  // Optional: with BREVO_API_KEY and EMAIL_FROM, buyers get an email when their enquiry moves
  // on, and the team (ENQUIRY_ALERT_EMAILS) one for each new enquiry.
  ENQUIRY_ALERT_EMAILS: commaSeparated.pipe(z.array(z.email())),
  // "on": each new enquiry is emailed to its showroom, with the buyer's name and number. Turn it on
  // once the addresses on Showrooms and cars have been checked (needs the two below).
  SHOWROOM_ENQUIRY_EMAILS: z.enum(["on", "off"]).default("off"),
  BREVO_API_KEY: optionalSecret.pipe(
    // Not the SMTP key (xsmtpsib-…), which stands next to it on the same page.
    z.string().startsWith("xkeysib-", "must be a Brevo API key (xkeysib-…)").optional(),
  ),
  EMAIL_FROM: optionalSecret.pipe(sender.optional()),
  // A token of our own, given to Brevo with the webhook: enquiry emails that come back return to
  // the inbox.
  BREVO_WEBHOOK_TOKEN: optionalSecret.pipe(
    z.string().min(32, "use at least 32 random characters").optional(),
  ),
  /** Where the app is, for links in emails. */
  APP_URL: z.url().default("http://localhost:3000"),

  // "yes": a production server starts although settings are missing (config/production.ts). Only for
  // trying the build.
  ALLOW_INCOMPLETE_SETUP: z.enum([INCOMPLETE_ALLOWED, "no"]).default("no"),

  // Optional: GET /metrics answers only with this token. Unset = the endpoint is off.
  METRICS_TOKEN: optionalSecret.pipe(
    z.string().min(16, "use at least 16 random characters").optional(),
  ),
  // Who is told when the API is in trouble (needs BREVO_API_KEY and EMAIL_FROM).
  ON_CALL_EMAILS: commaSeparated.pipe(z.array(z.email())),

  CLERK_SECRET_KEY: optionalSecret.pipe(
    z.string().startsWith("sk_", "must be a Clerk secret key (sk_…)").optional(),
  ),
  CLERK_JWT_KEY: optionalSecret,
  CLERK_AUTHORIZED_PARTIES: commaSeparated.pipe(z.array(origin)),
});

export type Config = {
  env: "development" | "test" | "production";
  /** Only with ALLOW_INCOMPLETE_SETUP: what a production server started without. */
  missingForProduction: string[];
  host: string;
  port: number;
  logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace";
  databaseUrl: string;
  /** Upper bound on this process's database connections. */
  databasePoolMax: number;
  /** 0 = no cache. */
  fairPriceCacheTtlSeconds: number;
  quoteAge: { oldAfterDays: number; hiddenAfterDays: number };
  /** How much evidence a public figure needs, and when a price looks odd. */
  market: { minDealers: number; minMatchedPurchases: number; unusualBps: number };
  corsAllowedOrigins: string[];
  /** Empty = admin routes from any network. */
  adminAllowedCidrs: string[];
  trustedProxyHops: number;
  /** Per caller: a signed-in buyer wherever they are, or an IP address when not signed in. */
  rateLimitPerMinute: number;
  /** Everyone behind one IP address together: flood protection, so set it well above that. */
  rateLimitPerIpPerMinute: number;
  /** Where processes count requests together; null = each its own. */
  redisUrl: string | null;
  /** false: another process (worker.ts) delivers events and runs the regular jobs. */
  backgroundJobs: boolean;
  /** Nobody approves what they entered themselves. */
  secondPerson: boolean;
  /** `null`: no emails are sent; everything is still in the app. */
  email: {
    apiKey: string;
    from: Sender;
    appUrl: string;
    enquiryAlertsTo: string[];
    toShowrooms: boolean;
  } | null;
  /** `null`: POST /v1/webhooks/brevo is off. */
  emailWebhookToken: string | null;
  metricsToken: string | null;
  /** Empty: problems are only logged. */
  onCallEmails: string[];
  /** Days a closed enquiry keeps the buyer's details; null = for ever. */
  enquiryKeepDays: number | null;
  /** `null` turns the admin routes off. */
  clerk: { secretKey: string; jwtKey: string | undefined; authorizedParties: string[] } | null;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid configuration:\n${problems}`);
  }
  const value = result.data;

  if (value.CLERK_SECRET_KEY && value.CLERK_AUTHORIZED_PARTIES.length === 0) {
    throw new Error(
      "Invalid configuration:\n  CLERK_AUTHORIZED_PARTIES: required when CLERK_SECRET_KEY is set",
    );
  }

  const { ENQUIRY_ALERT_EMAILS: recipients, BREVO_API_KEY: apiKey, EMAIL_FROM: from } = value;
  if (recipients.length > 0 && (!apiKey || !from)) {
    throw new Error(
      "Invalid configuration:\n  ENQUIRY_ALERT_EMAILS: needs BREVO_API_KEY and EMAIL_FROM too",
    );
  }

  const toShowrooms = value.SHOWROOM_ENQUIRY_EMAILS === "on";
  if (toShowrooms && (!apiKey || !from)) {
    throw new Error(
      "Invalid configuration:\n  SHOWROOM_ENQUIRY_EMAILS: needs BREVO_API_KEY and EMAIL_FROM too",
    );
  }

  if (value.ON_CALL_EMAILS.length > 0 && (!apiKey || !from)) {
    throw new Error(
      "Invalid configuration:\n  ON_CALL_EMAILS: needs BREVO_API_KEY and EMAIL_FROM too",
    );
  }

  if (value.QUOTE_HIDDEN_AFTER_DAYS < value.QUOTE_OLD_AFTER_DAYS) {
    throw new Error(
      "Invalid configuration:\n  QUOTE_HIDDEN_AFTER_DAYS: must not be below QUOTE_OLD_AFTER_DAYS",
    );
  }

  const missing = value.NODE_ENV === "production" ? missingForProduction(value) : [];
  if (missing.length > 0 && value.ALLOW_INCOMPLETE_SETUP !== INCOMPLETE_ALLOWED) {
    throw new Error(
      `Not ready for production (docs/release-checklist.md):\n  ${missing.join("\n  ")}`,
    );
  }

  return {
    env: value.NODE_ENV,
    missingForProduction: missing,
    host: value.HOST,
    port: value.PORT,
    logLevel: value.LOG_LEVEL,
    databaseUrl: value.DATABASE_URL,
    databasePoolMax: value.DATABASE_POOL_MAX,
    fairPriceCacheTtlSeconds: value.FAIR_PRICE_CACHE_TTL_SECONDS,
    quoteAge: {
      oldAfterDays: value.QUOTE_OLD_AFTER_DAYS,
      hiddenAfterDays: value.QUOTE_HIDDEN_AFTER_DAYS,
    },
    market: {
      minDealers: value.MARKET_MIN_SHOWROOMS,
      minMatchedPurchases: value.MARKET_MIN_PURCHASES,
      unusualBps: Math.round(value.MARKET_UNUSUAL_PERCENT * 100),
    },
    corsAllowedOrigins: value.CORS_ALLOWED_ORIGINS,
    adminAllowedCidrs: value.ADMIN_ALLOWED_CIDRS,
    trustedProxyHops: value.TRUSTED_PROXY_HOPS ?? 0,
    rateLimitPerMinute: value.RATE_LIMIT_PER_MINUTE,
    rateLimitPerIpPerMinute: value.RATE_LIMIT_PER_IP_PER_MINUTE,
    redisUrl: value.REDIS_URL ?? null,
    backgroundJobs: value.BACKGROUND_JOBS === "on",
    secondPerson: value.SECOND_PERSON === "required",
    email:
      apiKey && from
        ? {
            apiKey,
            from,
            appUrl: value.APP_URL.replace(/\/$/, ""),
            enquiryAlertsTo: recipients,
            toShowrooms,
          }
        : null,
    emailWebhookToken: value.BREVO_WEBHOOK_TOKEN ?? null,
    metricsToken: value.METRICS_TOKEN ?? null,
    onCallEmails: value.ON_CALL_EMAILS,
    enquiryKeepDays: value.ENQUIRY_KEEP_DAYS || null,
    clerk: value.CLERK_SECRET_KEY
      ? {
          secretKey: value.CLERK_SECRET_KEY,
          jwtKey: value.CLERK_JWT_KEY,
          authorizedParties: value.CLERK_AUTHORIZED_PARTIES,
        }
      : null,
  };
}
