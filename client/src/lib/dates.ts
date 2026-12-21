const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Today's date in India as YYYY-MM-DD, whatever the device's time zone. `toISOString()` gives
 * the UTC date, which is still yesterday between midnight and 05:30 IST.
 */
export function todayInIndia(now: Date = new Date()): string {
  return indiaDate.format(now); // en-CA formats as YYYY-MM-DD
}
