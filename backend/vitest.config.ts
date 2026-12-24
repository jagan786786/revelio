import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.integration.test.ts"],
        },
      },
      {
        // Needs a real Postgres: set TEST_DATABASE_URL. Each file gets a fresh database.
        test: {
          name: "integration",
          environment: "node",
          include: ["src/**/*.integration.test.ts"],
          fileParallelism: false,
          hookTimeout: 30_000,
          testTimeout: 20_000,
        },
      },
    ],
  },
});
