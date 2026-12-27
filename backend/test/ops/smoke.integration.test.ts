/** FQ-G07: the check after a release passes on a working API, and fails on a broken one. */
import { spawn } from "node:child_process";
import { join } from "node:path";
import { expect, it } from "vitest";
import { createIntegrationApp } from "../../src/testing/integration-app.js";

const SCRIPT = join(import.meta.dirname, "../../src/ops/smoke.ts");
const TSX = join(import.meta.dirname, "../../node_modules/.bin/tsx");

/** Run as a release script would. Not spawnSync: the API answers in this same process. */
const smoke = (address: string) =>
  new Promise<{ code: number | null; said: string }>((resolve) => {
    const run = spawn(TSX, [SCRIPT, address]);
    let said = "";
    run.stdout.on("data", (text: Buffer) => (said += text.toString()));
    run.stderr.on("data", (text: Buffer) => (said += text.toString()));
    run.on("close", (code) => {
      resolve({ code, said });
    });
  });

it("passes on an API that works, and says what is wrong with one that doesn't", async ({
  onTestFinished,
}) => {
  const api = await createIntegrationApp({
    METRICS_TOKEN: "a-token-for-the-smoke-test",
    ADMIN_ALLOWED_CIDRS: "203.0.113.0/24", // not where this runs: staff addresses say 403
  });
  onTestFinished(api.close);
  const address = await api.app.listen({ host: "127.0.0.1", port: 0 });

  const good = await smoke(address);
  expect(good.said).not.toContain("FAILED");
  expect(good.code).toBe(0);
  expect(good.said.match(/^ok /gm)).toHaveLength(5);

  // The insurance range forgotten: no car can be priced.
  await api.pool.query("UPDATE insurance_bands SET withdrawn_at = now()");
  const bad = await smoke(address);
  expect(bad.code).toBe(1);
  expect(bad.said).toMatch(/FAILED .*a car has a price/);
}, 60_000);
