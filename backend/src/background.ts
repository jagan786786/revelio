/**
 * What runs without anybody asking: delivering stored events, and the regular jobs. In the API's own
 * process (server.ts), or in one of its own (worker.ts).
 *
 * Several processes may run all of it at once: an event is claimed by one, the market comparison runs
 * in one a day, and the other jobs change nothing the second time.
 */
import type { FastifyBaseLogger } from "fastify";
import type { createContainer } from "./container.js";

const SETTLE_ROLES_MS = 5 * 60 * 1_000;
const CHECK_PRICES_MS = 10 * 60 * 1_000;
const COMPARE_MARKET_MS = 30 * 60 * 1_000;
const DAY_MS = 24 * 60 * 60 * 1_000;

type Work = Pick<
  ReturnType<typeof createContainer>,
  | "outbox"
  | "blankOldEnquiries"
  | "finishClosedAccounts"
  | "reconcileMarket"
  | "lookAtUncheckedPrices"
  | "settleRoleChanges"
>;
type Job = {
  everyMs: number;
  run: () => Promise<unknown>;
  /** What to log when it did something. */
  done: string;
};

const jobsOf = (work: Work): Record<string, Job> => ({
  "settle role changes": {
    everyMs: SETTLE_ROLES_MS,
    run: work.settleRoleChanges,
    done: "settled interrupted role changes",
  },
  // Cheap when there is nothing left to do; after midnight in India there is.
  "check shortlisted prices": {
    everyMs: CHECK_PRICES_MS,
    run: work.lookAtUncheckedPrices,
    done: "looked at the prices of shortlisted cars",
  },
  // Asked often, does its work once a day in one process. The first time it takes in every quote.
  "compare the market": {
    everyMs: COMPARE_MARKET_MS,
    run: work.reconcileMarket,
    done: "compared the market figures with their sources",
  },
  "blank old enquiries": {
    everyMs: DAY_MS,
    run: work.blankOldEnquiries,
    done: "blanked buyers' details in old enquiries",
  },
  "finish closed accounts": {
    everyMs: DAY_MS,
    run: work.finishClosedAccounts,
    done: "finished closing accounts for an older API",
  },
});

/** Starts everything now and keeps it going. Returns how to stop it. */
export function startBackground(work: Work, log: FastifyBaseLogger): () => Promise<void> {
  work.outbox.start();
  let stopped = false;
  const timers = Object.entries(jobsOf(work)).map(([job, { everyMs, run, done }]) => {
    let running = false;
    const once = async () => {
      if (running) return;
      running = true;
      try {
        const result = await run();
        if (result) log.info({ job, result }, done);
      } catch (error) {
        // Cut off by a shutdown: nothing is lost, the next start does it.
        if (!stopped) log.error({ err: error, job }, "a regular job failed; it runs again");
      } finally {
        running = false;
      }
    };
    void once();
    return setInterval(() => void once(), everyMs).unref();
  });
  return async () => {
    stopped = true;
    timers.forEach((timer) => {
      clearInterval(timer);
    });
    // Finishes the event in hand; the rest are stored for the next start.
    await work.outbox.stop();
  };
}
