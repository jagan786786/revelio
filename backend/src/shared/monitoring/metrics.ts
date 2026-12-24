/**
 * Numbers about how the API is doing, kept in memory and read two ways: GET /metrics gives them
 * to a monitoring system (Prometheus text format), and the AlertMonitor compares two readings to
 * see the last minute. Labels hold route patterns and statuses, never ids or personal data.
 *
 * Per process: with several replicas, scrape each one.
 */
const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] as const;

type Labels = Record<string, string>;
type Histogram = { labels: Labels; buckets: number[]; sum: number; count: number };
type Family<T> = { help: string; series: Map<string, T> };

export type DurationReading = { count: number; buckets: readonly number[] };

export class Metrics {
  private readonly counters = new Map<string, Family<{ labels: Labels; value: number }>>();
  private readonly histograms = new Map<string, Family<Histogram>>();

  count(name: string, help: string, labels: Labels = {}, by = 1): void {
    const family = familyOf(this.counters, name, help);
    const key = JSON.stringify(labels);
    const series = family.series.get(key) ?? { labels, value: 0 };
    series.value += by;
    family.series.set(key, series);
  }

  /** Records how long something took. */
  observe(name: string, help: string, seconds: number, labels: Labels = {}): void {
    const family = familyOf(this.histograms, name, help);
    const key = JSON.stringify(labels);
    const series = family.series.get(key) ?? {
      labels,
      buckets: BUCKETS.map(() => 0),
      sum: 0,
      count: 0,
    };
    // Cumulative, as Prometheus wants: a bucket counts everything up to its limit.
    BUCKETS.forEach((limit, i) => {
      if (seconds <= limit) series.buckets[i] = (series.buckets[i] ?? 0) + 1;
    });
    series.sum += seconds;
    series.count += 1;
    family.series.set(key, series);
  }

  total(name: string, matches: (labels: Labels) => boolean = () => true): number {
    let total = 0;
    for (const series of this.counters.get(name)?.series.values() ?? []) {
      if (matches(series.labels)) total += series.value;
    }
    return total;
  }

  /** Every series of a duration added up. */
  durations(name: string): DurationReading {
    const buckets = BUCKETS.map(() => 0);
    let count = 0;
    for (const series of this.histograms.get(name)?.series.values() ?? []) {
      count += series.count;
      series.buckets.forEach((n, i) => {
        buckets[i] = (buckets[i] ?? 0) + n;
      });
    }
    return { count, buckets };
  }

  /** Prometheus text format. `gauges` are read at this moment by the caller. */
  render(gauges: { name: string; help: string; value: number }[] = []): string {
    const lines: string[] = [];
    for (const [name, { help, series }] of this.counters) {
      lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} counter`);
      for (const { labels, value } of series.values()) lines.push(line(name, labels, value));
    }
    for (const [name, { help, series }] of this.histograms) {
      lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} histogram`);
      for (const { labels, buckets, sum, count } of series.values()) {
        BUCKETS.forEach((limit, i) => {
          lines.push(line(`${name}_bucket`, { ...labels, le: String(limit) }, buckets[i] ?? 0));
        });
        lines.push(
          line(`${name}_bucket`, { ...labels, le: "+Inf" }, count),
          line(`${name}_sum`, labels, sum),
          line(`${name}_count`, labels, count),
        );
      }
    }
    for (const { name, help, value } of gauges) {
      lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} gauge`, line(name, {}, value));
    }
    return lines.join("\n") + "\n";
  }
}

/**
 * The time 95 in 100 were at or under between two readings, as the limit of its bucket (so never
 * better than the truth). Null when nothing happened; Infinity beyond the last bucket.
 */
export function p95Between(before: DurationReading, now: DurationReading): number | null {
  const count = now.count - before.count;
  if (count <= 0) return null;
  const index = now.buckets.findIndex((n, i) => n - (before.buckets[i] ?? 0) >= count * 0.95);
  return BUCKETS[index] ?? Number.POSITIVE_INFINITY;
}

function familyOf<T>(families: Map<string, Family<T>>, name: string, help: string): Family<T> {
  const family = families.get(name) ?? { help, series: new Map<string, T>() };
  families.set(name, family);
  return family;
}

const escape = (value: string) =>
  value.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("\n", "\\n");

function line(name: string, labels: Labels, value: number): string {
  const pairs = Object.entries(labels).map(([key, text]) => `${key}="${escape(text)}"`);
  return `${name}${pairs.length > 0 ? `{${pairs.join(",")}}` : ""} ${String(value)}`;
}
