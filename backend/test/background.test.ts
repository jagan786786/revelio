/** The background work's own housekeeping, with jobs that do nothing. */
import { expect, it, vi } from "vitest";
import { startBackground } from "../src/background.js";
import { createLogger } from "../src/shared/logging/logger.js";

function setUp(reconcileMarket: (stop?: AbortSignal) => Promise<null>) {
  const nothing = () => Promise.resolve(0);
  const jobLog = {
    succeeded: vi.fn((_name: string, _everyMs: number) => Promise.resolve()),
    failed: vi.fn((_name: string, _everyMs: number) => Promise.resolve()),
  };
  const outbox = { start: vi.fn(), stop: vi.fn(() => Promise.resolve()), isMoving: () => true };
  const work = {
    ...{ outbox, jobLog, reconcileMarket },
    ...{ blankOldEnquiries: nothing, finishClosedAccounts: nothing },
    ...{ lookAtUncheckedPrices: nothing, settleRoleChanges: nothing },
  } as unknown as Parameters<typeof startBackground>[0];
  return { stop: startBackground(work, createLogger({ logLevel: "silent" as "fatal" })), jobLog };
}
const names = (calls: { mock: { calls: [string, number][] } }) => calls.mock.calls.map(([n]) => n);

it("tells a running job to stop, and waits until it has", async () => {
  const steps: string[] = [];
  const { stop, jobLog } = setUp(async (signal) => {
    await new Promise<void>((resolve) => {
      signal?.addEventListener("abort", () => {
        steps.push("told");
        setTimeout(resolve, 50);
      });
    });
    steps.push("ended");
    return null;
  });
  await vi.waitFor(() => {
    expect(names(jobLog.succeeded)).toHaveLength(5);
  });
  await stop();
  expect(steps).toEqual(["told", "ended"]); // only now may the database be closed
  expect(names(jobLog.succeeded)).not.toContain("compare the market"); // cut short isn't done
});

it("writes down which job failed, and the others go on", async () => {
  const { stop, jobLog } = setUp(() => Promise.reject(new Error("no")));
  await vi.waitFor(() => {
    expect(names(jobLog.failed)).toEqual(["compare the market"]);
    expect(names(jobLog.succeeded)).toHaveLength(5);
  });
  await stop();
});
