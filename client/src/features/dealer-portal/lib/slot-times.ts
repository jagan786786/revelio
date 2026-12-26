const MINUTE = 60_000;

/**
 * One time after another from `from` to `to` on that day in India, each `minutes` long; the last one
 * ends by `to`. As the API takes them: instants.
 */
export function slotTimes(
  { date, from, to }: { date: string; from: string; to: string },
  minutes: number,
): string[] {
  const start = Date.parse(`${date}T${from}:00+05:30`);
  const end = Date.parse(`${date}T${to}:00+05:30`);
  if (Number.isNaN(start) || Number.isNaN(end) || minutes < 15) return [];
  const count = Math.max(0, Math.floor((end - start) / (minutes * MINUTE)));
  return Array.from({ length: count }, (_, n) =>
    new Date(start + n * minutes * MINUTE).toISOString(),
  );
}
