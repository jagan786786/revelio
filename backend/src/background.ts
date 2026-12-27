/**
 * What runs without anybody asking: delivering stored events, and the regular jobs. In the API's own
 * process (server.ts), or in one of its own (worker.ts).
 *
 * Several processes may run all of it at once: an event is claimed by one, the market comparison runs
 * in one a day, and the other jobs change nothing the second time.
 */
import type { FastifyBaseLogger } from "fastify";
import type { createContainer } from "./container.js";
import { DELIVERY } from "./shared/monitoring/job-log.js";

const SETTLE_ROLES_MS = 5 * 60 * 1_000;
const CHECK_PRICES_MS = 10 * 60 * 1_000;
const COMPARE_MARKET_MS = 30 * 60 * 1_000;
/** How often delivery says that it is alive, and how long it may be silent. */
const BEAT_MS = 30_000;
export const SILENT_MS = 3 * 60_000;
const DAY_MS = 24 * 60 * 60 * 1_000;

type Work = Pick<
  ReturnType<typeof createContainer>,
  | "outbox"
  | "jobLog"
  | "blankOldEnquiries"
  | "finishClosedAccounts"
  | "reconcileMarket"
  | "lookAtUncheckedPrices"
  | "settleRoleChanges"
>;
type Job = {
  everyMs: number;
  /** `stop`: end soon, at a point where nothing is half done. */
  run: (stop: AbortSignal) => Promise<unknown>;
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
  const { outbox, jobLog } = work;
  const stop = new AbortController();
  const running = new Map<string, Promise<void>>();

  const once = async (job: string, { everyMs, run, done }: Job) => {
    try {
      const result = await run(stop.signal);
      if (result) log.info({ job, result }, done);
      // Cut short isn't done: whoever is next does it.
      if (!stop.signal.aborted) await jobLog.succeeded(job, everyMs);
    } catch (error) {
      log.error({ err: error, job }, "a regular job failed; it runs again");
      await jobLog.failed(job, everyMs).catch(() => undefined);
    }
  };
  const keepGoing = (name: string, job: Job) => {
    const start = () => {
      if (running.has(name) || stop.signal.aborted) return;
      const run = once(name, job).finally(() => running.delete(name));
      running.set(name, run);
    };
    start();
    return setInterval(start, job.everyMs).unref();
  };

  outbox.start();
  const alive: Job = {
    everyMs: BEAT_MS,
    run: () =>
      outbox.isMoving(SILENT_MS)
        ? Promise.resolve()
        : Promise.reject(new Error("delivering stored events hangs")),
    done: "",
  };
  const timers = [
    ...Object.entries(jobsOf(work)).map(([name, job]) => keepGoing(name, job)),
    keepGoing(DELIVERY, alive),
  ];
  // Everything in hand is finished before the caller closes the database.
  return async () => {
    stop.abort();
    timers.forEach((timer) => {
      clearInterval(timer);
    });
    await Promise.all([outbox.stop(), ...running.values()]);
  };
}
