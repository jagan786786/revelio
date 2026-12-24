import { defineConfig } from "@playwright/test";

/**
 * Browser tests (e2e/): the built app against the real API on a throwaway Postgres, with only the
 * sign-in replaced. Run them with `npm run e2e`; TEST_DATABASE_URL says where Postgres is, and
 * backend/ needs its `npm ci`.
 */
const APP = "http://localhost:3199";
const API = "http://localhost:8099";
const stop = { signal: "SIGTERM", timeout: 10_000 } as const;

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./e2e-results",
  // One database for all of them, and pages of one test change what another would see.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: APP,
    // The Chrome that is installed: nothing to download here or in CI.
    channel: "chrome",
    locale: "en-IN",
    timezoneId: "Asia/Kolkata",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node --import tsx src/testing/e2e-server.ts",
      cwd: "../backend",
      url: `${API}/readyz`,
      gracefulShutdown: stop,
      stdout: "pipe",
    },
    {
      command: "npx next build && npx next start -p 3199",
      url: `${APP}/sign-in`,
      env: {
        FAIRQUOTE_E2E: "true",
        NEXT_PUBLIC_FAIRQUOTE_API_URL: API,
        NEXT_PUBLIC_BUSINESS_NAME: "Example Motors Pvt Ltd",
        NEXT_PUBLIC_BUSINESS_ADDRESS: "1 Example Road, Hyderabad",
        NEXT_PUBLIC_GRIEVANCE_OFFICER: "A. Person",
        NEXT_PUBLIC_GRIEVANCE_EMAIL: "privacy@example.com",
      },
      timeout: 240_000,
      gracefulShutdown: stop,
    },
  ],
});
