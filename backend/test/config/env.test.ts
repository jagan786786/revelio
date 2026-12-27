import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/env.js";

const minimal = { DATABASE_URL: "postgres://u:p@localhost:5432/fairquote" };

describe("loadConfig", () => {
  it("applies safe defaults", () => {
    expect(loadConfig(minimal)).toEqual({
      env: "development",
      missingForProduction: [],
      redisUrl: null,
      backgroundJobs: true,
      host: "0.0.0.0",
      port: 8080,
      logLevel: "info",
      databaseUrl: minimal.DATABASE_URL,
      databasePoolMax: 10,
      fairPriceCacheTtlSeconds: 60,
      corsAllowedOrigins: [],
      adminAllowedCidrs: [],
      trustedProxyHops: 0,
      rateLimitPerMinute: 60,
      rateLimitPerIpPerMinute: 600,
      email: null,
      emailWebhookToken: null,
      secondPerson: true,
      enquiryKeepDays: null,
      metricsToken: null,
      onCallEmails: [],
      quoteAge: { oldAfterDays: 15, hiddenAfterDays: 45 },
      market: { minDealers: 5, minMatchedPurchases: 10, unusualBps: 1_500 },
      clerk: null,
    });
  });

  it("parses lists and numbers", () => {
    const config = loadConfig({
      ...minimal,
      PORT: "9000",
      CORS_ALLOWED_ORIGINS: "https://fairquote.in, http://localhost:3000",
      TRUSTED_PROXY_HOPS: "1",
      CLERK_SECRET_KEY: "sk_test_abc",
      CLERK_AUTHORIZED_PARTIES: "https://fairquote.in",
    });

    expect(config.port).toBe(9000);
    expect(config.corsAllowedOrigins).toEqual(["https://fairquote.in", "http://localhost:3000"]);
    expect(config.trustedProxyHops).toBe(1);
    expect(config.clerk).toEqual({
      secretKey: "sk_test_abc",
      jwtKey: undefined,
      authorizedParties: ["https://fairquote.in"],
    });
  });

  describe("a production server", () => {
    const ready = {
      ...{ ...minimal, NODE_ENV: "production", APP_URL: "https://fairquote.in" },
      ...{ CORS_ALLOWED_ORIGINS: "https://fairquote.in", TRUSTED_PROXY_HOPS: "0" },
      ...{ CLERK_SECRET_KEY: "sk_live_abc", CLERK_AUTHORIZED_PARTIES: "https://fairquote.in" },
      ...{ METRICS_TOKEN: "0123456789abcdef", ENQUIRY_KEEP_DAYS: "0" },
      ...{ ON_CALL_EMAILS: "owner@fairquote.in", BREVO_API_KEY: "xkeysib-1" },
      EMAIL_FROM: "hello@fairquote.in",
    };
    it("starts with everything set, also when the answer is 'none' or 'for ever'", () => {
      expect(loadConfig(ready)).toMatchObject({ trustedProxyHops: 0, enquiryKeepDays: null });
    });
    it.each([
      ...["METRICS_TOKEN", "ON_CALL_EMAILS", "ENQUIRY_KEEP_DAYS", "TRUSTED_PROXY_HOPS"],
      ...["CORS_ALLOWED_ORIGINS", "APP_URL", "CLERK_SECRET_KEY"],
    ])("doesn't start without %s, and says which one", (setting) => {
      expect(() => loadConfig({ ...ready, [setting]: undefined })).toThrow(setting);
      if (setting !== "APP_URL") {
        expect(() => loadConfig({ ...ready, [setting]: "" })).toThrow(setting);
      }
    });
    it.each([
      [{ CLERK_SECRET_KEY: "sk_test_abc" }, "CLERK_SECRET_KEY"],
      [{ CORS_ALLOWED_ORIGINS: "http://fairquote.in" }, "CORS_ALLOWED_ORIGINS"],
      [{ APP_URL: "https://localhost:3000" }, "APP_URL"],
    ])("isn't fooled by %o", (change, setting) => {
      expect(() => loadConfig({ ...ready, ...change })).toThrow(setting);
    });
    it("names everything at once, and can be tried on purpose", () => {
      const bare = { ...minimal, NODE_ENV: "production" };
      expect(() => loadConfig(bare)).toThrow(/METRICS_TOKEN[\s\S]*ENQUIRY_KEEP_DAYS/);
      const tried = loadConfig({ ...bare, ALLOW_INCOMPLETE_SETUP: "yes" });
      expect(tried.missingForProduction).toHaveLength(7);
    });
    it("asks nothing of a development server", () => {
      expect(loadConfig(minimal).missingForProduction).toEqual([]);
    });
  });

  it("market figures need five dealers and ten purchases at least, whatever is set", () => {
    expect(() => loadConfig({ ...minimal, MARKET_MIN_SHOWROOMS: "4" })).toThrow();
    expect(() => loadConfig({ ...minimal, MARKET_MIN_PURCHASES: "9" })).toThrow();
    expect(loadConfig({ ...minimal, MARKET_MIN_SHOWROOMS: "7" }).market.minDealers).toBe(7);
  });

  it("treats an empty Clerk key as admin routes switched off", () => {
    expect(loadConfig({ ...minimal, CLERK_SECRET_KEY: "" }).clerk).toBeNull();
  });

  it.each([
    [{ DATABASE_URL: "mysql://localhost/db" }, "DATABASE_URL"],
    [{ ...minimal, PORT: "eighty" }, "PORT"],
    [{ ...minimal, DATABASE_POOL_MAX: "0" }, "DATABASE_POOL_MAX"],
    [{ ...minimal, ADMIN_ALLOWED_CIDRS: "10.0.0.0/33" }, "ADMIN_ALLOWED_CIDRS"],
    [{ ...minimal, ADMIN_ALLOWED_CIDRS: "office" }, "ADMIN_ALLOWED_CIDRS"],
    [{ ...minimal, CORS_ALLOWED_ORIGINS: "not a url" }, "CORS_ALLOWED_ORIGINS"],
    [{ ...minimal, CLERK_SECRET_KEY: "pk_test_abc" }, "CLERK_SECRET_KEY"],
    [{ ...minimal, CLERK_SECRET_KEY: "sk_test_abc" }, "CLERK_AUTHORIZED_PARTIES"],
    [{ ...minimal, EMAIL_FROM: "FairQuote" }, "EMAIL_FROM"], // no address
    [{ ...minimal, BREVO_API_KEY: "xsmtpsib-1" }, "BREVO_API_KEY"], // the SMTP key
    [{ ...minimal, BREVO_WEBHOOK_TOKEN: "short" }, "BREVO_WEBHOOK_TOKEN"],
    [{ ...minimal, SHOWROOM_ENQUIRY_EMAILS: "on" }, "SHOWROOM_ENQUIRY_EMAILS"], // no provider
    [{ ...minimal, SHOWROOM_ENQUIRY_EMAILS: "true" }, "SHOWROOM_ENQUIRY_EMAILS"],
  ])("rejects bad input and names the variable (%#)", (env, variable) => {
    expect(() => loadConfig(env)).toThrow(variable);
  });

  it.each([
    [
      "FairQuote <hello@fairquote.example>",
      { name: "FairQuote", email: "hello@fairquote.example" },
    ],
    ["hello@fairquote.example", { email: "hello@fairquote.example" }],
  ])("reads the sender %s", (text, from) => {
    const config = loadConfig({ ...minimal, BREVO_API_KEY: "xkeysib-1", EMAIL_FROM: text });
    expect(config.email?.from).toEqual(from);
  });

  it("takes an origin as a browser sends it, however it was typed", () => {
    const { corsAllowedOrigins, clerk } = loadConfig({
      ...minimal,
      CORS_ALLOWED_ORIGINS:
        "https://FairQuote.in/, https://www.fairquote.in:443,http://localhost:3000/",
      ...{ CLERK_SECRET_KEY: "sk_test_abc", CLERK_AUTHORIZED_PARTIES: "https://fairquote.in/" },
    });
    expect(corsAllowedOrigins).toEqual([
      ...["https://fairquote.in", "https://www.fairquote.in", "http://localhost:3000"],
    ]);
    expect(clerk?.authorizedParties).toEqual(["https://fairquote.in"]);
  });

  it.each([
    "https://fairquote.in/app",
    "https://*.fairquote.in",
    "ftp://fairquote.in",
    "https://a.in?x=1",
  ])("refuses %s as an origin: no browser would ever send it", (address) => {
    expect(() => loadConfig({ ...minimal, CORS_ALLOWED_ORIGINS: address })).toThrow(
      /CORS_ALLOWED_ORIGINS.*without a path/,
    );
  });
});
