const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Minutes after midnight. */
type Hours = { from: number; to: number };
export type OpenState = { open: true; until: string } | { open: false; opens: string };

const PART =
  /^(.*?)\s*\b(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*(?:-|–|—|to)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)$/i;

function minutes(text: string): number | null {
  const found = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i.exec(text.trim());
  if (!found) return null;
  const [, hour, minute = "0", half] = found;
  let hours = Number(hour);
  if (half) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (half.toLowerCase() === "pm" ? 12 : 0);
  }
  const all = hours * 60 + Number(minute);
  return Number(minute) < 60 && all <= 24 * 60 ? all : null;
}

const dayOf = (text: string) =>
  DAYS.findIndex((day) => new RegExp(`^${day}[a-z]*$`, "i").test(text.trim()));

/** The days a part is about; null when it doesn't say, or in a way we don't know. */
function daysOf(text: string): number[] | null {
  const said = text.replace(/:$/, "").trim();
  if (/^(daily|every ?day|all days)$/i.test(said)) return [0, 1, 2, 3, 4, 5, 6];
  const ends = said.split(/\s*(?:-|–|—|\bto\b)\s*/i).map(dayOf);
  if (ends.length > 2 || ends.includes(-1)) return null;
  const [first, last = first] = ends as [number, number?];
  const days = [first];
  while (days.at(-1) !== last) days.push((days.at(-1)! + 1) % 7);
  return days;
}

/** The week in "Mon–Sat 9:30–19:30, Sun 10:00–14:00". Null as soon as one part isn't clear. */
function weekOf(text: string): (Hours | undefined)[] | null {
  const week: (Hours | undefined)[] = Array.from({ length: 7 });
  const closed: number[] = [];
  for (const part of text.split(/[,;]/).map((one) => one.trim())) {
    const shut = /^(.+?)\s*:?\s*closed$/i.exec(part);
    if (shut) {
      const days = daysOf(shut[1]!);
      if (!days) return null;
      closed.push(...days);
      continue;
    }
    const [, said = "", start = "", end = ""] = PART.exec(part) ?? [];
    const [days, from, to] = [daysOf(said), minutes(start), minutes(end)];
    if (!days || from === null || to === null || to <= from) return null;
    for (const day of days) week[day] = { from, to };
  }
  // Last, whichever was written first: "Daily 9:00–19:00, Sun closed" is closed on Sunday.
  for (const day of closed) week[day] = undefined;
  return week;
}

/** 1170 → "7:30 pm" */
function sayTime(at: number): string {
  const [hour, minute] = [Math.floor(at / 60) % 24, at % 60];
  const past = minute === 0 ? "" : `:${String(minute).padStart(2, "0")}`;
  return `${String(hour % 12 || 12)}${past} ${hour < 12 ? "am" : "pm"}`;
}

const clock = new Intl.DateTimeFormat("en-GB", {
  ...{ weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  timeZone: "Asia/Kolkata",
});

/**
 * Whether a showroom is open at this moment in India, by its usual hours. Null when they were written in
 * a way that leaves a doubt (no days, a note): then only the text itself is shown.
 */
export function openState(hours: string | null, now: Date = new Date()): OpenState | null {
  const week = hours === null ? null : weekOf(hours);
  if (!week?.some(Boolean)) return null;
  const parts = Object.fromEntries(
    clock.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  const today = dayOf(parts.weekday!);
  const at = Number(parts.hour) * 60 + Number(parts.minute);
  const here = week[today];
  if (here && at >= here.from && at < here.to) return { open: true, until: sayTime(here.to) };
  if (here && at < here.from) return { open: false, opens: `at ${sayTime(here.from)}` };
  for (let ahead = 1; ahead <= 7; ahead += 1) {
    const day = (today + ahead) % 7;
    const next = week[day];
    if (next)
      return {
        open: false,
        opens: `${ahead === 1 ? "tomorrow" : DAY_NAMES[day]!} at ${sayTime(next.from)}`,
      };
  }
  return null;
}
