/**
 * Looks at the API every minute and tells the on-call owner when something is wrong, again every
 * hour while it stays wrong, and once more when it is over.
 *
 * It runs inside the API, so it can't report the API being down: an uptime check on /readyz from
 * outside does that (docs/operations.md). Each replica watches itself.
 */
import { p95Between, type Metrics } from "./metrics.js";
import { APP_ERRORS, POOL_WAIT_SECONDS, REQUEST_SECONDS, REQUESTS } from "./names.js";

export type JobStats = {
  /** Stored events and alerts given up on after too many tries. */
  failed: number;
  /** When the oldest event that should have been delivered by now became due. */
  oldestDueAt: Date | null;
};

export type Alert = {
  name: string;
  status: "firing" | "resolved" | "test";
  message: string;
  at: Date;
};

/** When to wake someone. Measured over the minute between two checks. */
export const THRESHOLDS = {
  /** Server errors (5xx) in a minute. One is a bug to read about, not to wake up for. */
  serverErrors: 5,
  /** Below this many requests, one slow one would decide the p95. */
  minRequests: 20,
  requestP95Seconds: 1,
  poolWaitP95Seconds: 0.25,
  notificationLateMinutes: 10,
  /** Broken pages in an hour: a pilot has too few buyers for them to come in one minute. */
  appErrorsPerHour: 5,
} as const;

const REMIND_AFTER_MS = 60 * 60_000;
/** Alerts kept while they can't be sent. Beyond this, the oldest say nothing new. */
const MOST_UNSENT = 50;

export type AlertMonitorOptions = {
  metrics: Metrics;
  /** Reads the database, so it failing is itself a finding. */
  jobs: () => Promise<JobStats>;
  /** Rejects when processes can't count requests together. Absent: they needn't. */
  sharedLimits?: (() => Promise<void>) | undefined;
  /** The background work that nobody has got done in time, here or in a worker. */
  lateWork?: () => Promise<string[]>;
  notify: (alert: Alert) => Promise<unknown>;
  onError?: (error: unknown) => void;
  now?: () => Date;
};

export class AlertMonitor {
  /** Raised but not sent yet, oldest first. Many problems are over a minute later; their alert isn't. */
  private unsent: Alert[] = [];
  private checking = false;
  private readonly firing = new Map<string, { message: string; toldAt: number }>();
  private last;
  /** App errors in each of the last 60 checks. */
  private readonly appErrors: number[] = [];
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly options: AlertMonitorOptions) {
    this.last = this.read();
  }

  start(everyMs = 60_000): void {
    this.timer ??= setInterval(() => void this.check(), everyMs).unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Never throws: a broken alert must not take the API with it. */
  async check(): Promise<void> {
    if (this.checking) return; // the last one still waits for the database or the email
    this.checking = true;
    try {
      const problems = await this.problems();
      for (const [name, message] of problems) this.raise(name, message);
      for (const [name, { message }] of this.firing) {
        if (problems.has(name)) continue;
        this.add({ name, status: "resolved", message: `Over: ${message}` });
        this.firing.delete(name);
      }
      await this.sendUnsent();
    } catch (error) {
      this.options.onError?.(error);
    } finally {
      this.checking = false;
    }
  }

  private raise(name: string, message: string): void {
    const now = this.now().getTime();
    const known = this.firing.get(name);
    if (known && now - known.toldAt < REMIND_AFTER_MS) return;
    this.add({ name, status: "firing", message });
    this.firing.set(name, { message, toldAt: now });
  }

  private add(alert: Omit<Alert, "at">): void {
    this.unsent = [...this.unsent, { ...alert, at: this.now() }].slice(-MOST_UNSENT);
  }

  /**
   * One that fails is kept for the next check, with the later ones about the same problem: nobody
   * should read that something is over before they heard of it. Other problems aren't held up.
   */
  private async sendUnsent(): Promise<void> {
    const failed: Alert[] = [];
    for (const alert of this.unsent) {
      if (failed.some((earlier) => earlier.name === alert.name)) {
        failed.push(alert);
        continue;
      }
      try {
        await this.options.notify(alert);
      } catch (error) {
        failed.push(alert);
        this.options.onError?.(error);
      }
    }
    this.unsent = failed;
  }

  private async problems(): Promise<Map<string, string>> {
    const before = this.last;
    const now = this.read();
    this.last = now;
    const problems = new Map<string, string>();

    const errors = now.errors - before.errors;
    if (errors >= THRESHOLDS.serverErrors) {
      problems.set("server_errors", `${String(errors)} requests failed in the last minute.`);
    }
    if (now.requests.count - before.requests.count >= THRESHOLDS.minRequests) {
      const p95 = p95Between(before.requests, now.requests);
      if (p95 !== null && p95 > THRESHOLDS.requestP95Seconds) {
        problems.set("slow_requests", `The slowest 5% of requests take over ${lowerLimit(p95)} s.`);
      }
    }
    const wait = p95Between(before.pool, now.pool);
    if (wait !== null && wait > THRESHOLDS.poolWaitP95Seconds) {
      problems.set(
        "database_connections",
        `Requests wait for a database connection (over ${lowerLimit(wait)} s).`,
      );
    }

    this.appErrors.push(now.appErrors - before.appErrors);
    if (this.appErrors.length > 60) this.appErrors.shift();
    const broken = this.appErrors.reduce((sum, count) => sum + count, 0);
    if (broken >= THRESHOLDS.appErrorsPerHour) {
      problems.set("app_errors", "Pages keep breaking in people's browsers.");
    }

    try {
      const { failed, oldestDueAt } = await this.options.jobs();
      if (failed > 0) {
        problems.set("failed_jobs", `${String(failed)} notifications were given up on.`);
      }
      const late = oldestDueAt ? (this.now().getTime() - oldestDueAt.getTime()) / 60_000 : 0;
      if (late > THRESHOLDS.notificationLateMinutes) {
        problems.set("late_notifications", "Notifications are more than 10 minutes late.");
      }
    } catch {
      problems.set("database_down", "The API can't read its database.");
    }
    // Failing means that the database is down, which is said above.
    const late = (await this.options.lateWork?.().catch(() => [])) ?? [];
    if (late.length > 0) {
      problems.set("background_work", `Nobody has done this in time: ${late.join(", ")}.`);
    }
    try {
      await this.options.sharedLimits?.();
    } catch {
      problems.set(
        "shared_limits",
        "Redis doesn't answer: each process counts requests by itself, so the limits are looser.",
      );
    }
    return problems;
  }

  private read() {
    const { metrics } = this.options;
    return {
      errors: metrics.total(REQUESTS, ({ status }) => status === "5xx"),
      appErrors: metrics.total(APP_ERRORS),
      requests: metrics.durations(REQUEST_SECONDS),
      pool: metrics.durations(POOL_WAIT_SECONDS),
    };
  }

  private now(): Date {
    return this.options.now?.() ?? new Date();
  }
}

/** p95 is known as "between two limits"; say the one it is certainly over. */
const LIMITS = [0.25, 0.5, 1, 2.5, 5, 10];
const lowerLimit = (seconds: number) =>
  String(LIMITS.filter((limit) => limit < seconds).at(-1) ?? 0);
