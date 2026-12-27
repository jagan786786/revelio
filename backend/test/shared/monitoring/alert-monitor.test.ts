import { describe, expect, it } from "vitest";
import { AlertMonitor, type Alert } from "../../../src/shared/monitoring/alert-monitor.js";
import { Metrics, p95Between } from "../../../src/shared/monitoring/metrics.js";
import {
  APP_ERRORS,
  POOL_WAIT_SECONDS,
  REQUEST_SECONDS,
  REQUESTS,
} from "../../../src/shared/monitoring/names.js";

const START = Date.parse("2026-12-24T06:00:00Z");
const MINUTE = 60_000;

function setUp() {
  const metrics = new Metrics();
  const told: Alert[] = [];
  const state = {
    now: START,
    failed: 0,
    oldestDueAt: null as Date | null,
    databaseUp: true,
    redisUp: true,
    late: [] as string[],
    emailUp: true,
    /** The one alert that can't be sent. */
    stuck: "",
    failNext: 0,
  };
  const monitor = new AlertMonitor({
    metrics,
    jobs: () =>
      state.databaseUp
        ? Promise.resolve({ failed: state.failed, oldestDueAt: state.oldestDueAt })
        : Promise.reject(new Error("ECONNREFUSED")),
    lateWork: () =>
      state.databaseUp ? Promise.resolve(state.late) : Promise.reject(new Error("ECONNREFUSED")),
    sharedLimits: () =>
      state.redisUp ? Promise.resolve() : Promise.reject(new Error("no answer")),
    notify: (alert) => {
      if (!state.emailUp || alert.name === state.stuck || state.failNext-- > 0)
        return Promise.reject(new Error("no email"));
      told.push(alert);
      return Promise.resolve();
    },
    now: () => new Date(state.now),
  });
  /** One minute later: what was told since the last check. */
  const nextMinute = async (minutes = 1) => {
    state.now += minutes * MINUTE;
    await monitor.check();
    return told.splice(0).map(({ name, status }) => `${name} ${status}`);
  };
  const requests = (count: number, seconds: number, status = "2xx") => {
    for (let i = 0; i < count; i++) {
      metrics.count(REQUESTS, "", { status });
      metrics.observe(REQUEST_SECONDS, "", seconds);
    }
  };
  return { metrics, state, nextMinute, requests };
}

describe("AlertMonitor", () => {
  it("says when nobody does the background work, but not on top of a database that is down", async () => {
    const { state, nextMinute } = setUp();
    state.late = ["deliver stored events"];
    expect(await nextMinute()).toEqual(["background_work firing"]);
    state.late = [];
    expect(await nextMinute()).toEqual(["background_work resolved"]);
    state.databaseUp = false;
    expect(await nextMinute()).toEqual(["database_down firing"]);
  });

  it("says when requests aren't counted together any more, and when they are again", async () => {
    const { state, nextMinute } = setUp();
    state.redisUp = false;
    expect(await nextMinute()).toEqual(["shared_limits firing"]);
    state.redisUp = true;
    expect(await nextMinute()).toEqual(["shared_limits resolved"]);
  });

  it("says nothing while all is well", async () => {
    const { nextMinute, requests } = setUp();
    requests(500, 0.02);
    requests(4, 0.02, "5xx"); // a bug to read about, not to wake up for
    expect(await nextMinute()).toEqual([]);
  });

  it("tells once when something breaks, again after an hour, and when it is over", async () => {
    const { state, nextMinute } = setUp();
    state.databaseUp = false;
    expect(await nextMinute()).toEqual(["database_down firing"]);
    expect(await nextMinute()).toEqual([]);
    expect(await nextMinute(60)).toEqual(["database_down firing"]);
    state.databaseUp = true;
    expect(await nextMinute()).toEqual(["database_down resolved"]);
    expect(await nextMinute()).toEqual([]);
  });

  it("counts errors of the last minute only", async () => {
    const { nextMinute, requests } = setUp();
    requests(5, 0.02, "5xx");
    expect(await nextMinute()).toEqual(["server_errors firing"]);
    expect(await nextMinute()).toEqual(["server_errors resolved"]);
  });

  it("adds up broken pages over an hour", async () => {
    const { metrics, nextMinute } = setUp();
    for (let minute = 0; minute < 4; minute++) {
      metrics.count(APP_ERRORS, "");
      expect(await nextMinute()).toEqual([]);
    }
    metrics.count(APP_ERRORS, "");
    expect(await nextMinute()).toEqual(["app_errors firing"]);
    for (let minute = 0; minute < 55; minute++) expect(await nextMinute()).toEqual([]);
    expect(await nextMinute()).toEqual(["app_errors resolved"]);
  });

  it("notices slow requests and waiting for a connection, not one slow request", async () => {
    const { metrics, nextMinute, requests } = setUp();
    requests(5, 3);
    expect(await nextMinute()).toEqual([]);
    requests(90, 0.1);
    requests(10, 3);
    metrics.observe(POOL_WAIT_SECONDS, "", 0.4);
    expect(await nextMinute()).toEqual(["slow_requests firing", "database_connections firing"]);
  });

  it("notices notifications given up on, and late ones", async () => {
    const { state, nextMinute } = setUp();
    state.failed = 1;
    state.oldestDueAt = new Date(START - 5 * MINUTE);
    expect(await nextMinute()).toEqual(["failed_jobs firing"]);
    expect(await nextMinute(10)).toEqual(["late_notifications firing"]);
  });

  it("tries again next minute when the alert itself couldn't be sent", async () => {
    const { state, nextMinute } = setUp();
    state.failed = 1;
    state.emailUp = false;
    expect(await nextMinute()).toEqual([]);
    state.emailUp = true;
    expect(await nextMinute()).toEqual(["failed_jobs firing"]);
  });

  it("still tells about a problem that was over before the alert could be sent", async () => {
    const { state, nextMinute, requests } = setUp();
    requests(5, 0.02, "5xx");
    state.emailUp = false;
    expect(await nextMinute()).toEqual([]);
    expect(await nextMinute()).toEqual([]);
    state.emailUp = true;
    expect(await nextMinute()).toEqual(["server_errors firing", "server_errors resolved"]);
    expect(await nextMinute()).toEqual([]);
  });

  it("never says that something is over before saying what", async () => {
    const { state, nextMinute, requests } = setUp();
    requests(5, 0.02, "5xx");
    state.failNext = 1;
    expect(await nextMinute()).toEqual([]);
    state.failNext = 1; // the alert fails again; "over" would get through
    expect(await nextMinute()).toEqual([]);
    expect(await nextMinute()).toEqual(["server_errors firing", "server_errors resolved"]);
  });

  it("one alert that can't be sent holds up no other", async () => {
    const { state, nextMinute, requests } = setUp();
    state.stuck = "server_errors";
    state.failed = 1;
    requests(5, 0.02, "5xx");
    expect(await nextMinute()).toEqual(["failed_jobs firing"]);
  });
});

describe("Metrics", () => {
  it("writes the Prometheus format", () => {
    const metrics = new Metrics();
    metrics.count("a_total", "Things", { route: 'x"y' });
    metrics.observe("b_seconds", "Time", 0.3);
    const text = metrics.render([{ name: "c", help: "Now", value: 2 }]);
    expect(text).toContain('# TYPE a_total counter\na_total{route="x\\"y"} 1\n');
    expect(text).toContain('b_seconds_bucket{le="0.25"} 0\nb_seconds_bucket{le="0.5"} 1\n');
    expect(text).toContain("b_seconds_sum 0.3\nb_seconds_count 1\n");
    expect(text).toContain("# TYPE c gauge\nc 2\n");
  });

  it("reads the p95 as the limit of its bucket", () => {
    const metrics = new Metrics();
    const nothing = metrics.durations("x");
    expect(p95Between(nothing, nothing)).toBeNull();
    for (let i = 0; i < 95; i++) metrics.observe("x", "", 0.02);
    for (let i = 0; i < 5; i++) metrics.observe("x", "", 20);
    expect(p95Between(nothing, metrics.durations("x"))).toBe(0.025);
    metrics.observe("x", "", 20);
    expect(p95Between(nothing, metrics.durations("x"))).toBe(Number.POSITIVE_INFINITY);
  });
});
