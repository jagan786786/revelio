import { apiBaseUrl } from "@/config/api-base-url";
import { routes } from "@/config/navigation";

/**
 * Tells the API that a page broke here, so that someone finds out (backend `app-errors`: log,
 * metrics, on-call email). An error's text can quote anything on the page, a buyer's name too, so
 * it stays in the browser: only the kind of error, our own page and the places in our own code go.
 *
 * Never throws, and stops after a few: an error in a loop is still one problem.
 */
const MOST_PER_VISIT = 5;
const reported = new Set<string>();

/** Noise from the browser and its extensions, not from us. */
const NOT_OURS = [
  /^Script error\.?$/,
  /^ResizeObserver loop/,
  /(chrome|moz|safari-web)-extension:/,
];
const PAGES: readonly string[] = [...Object.values(routes), "/sign-in", "/sign-up"];
/** "_next/static/chunks/0ab1c.js:1:2345", as every browser writes it somewhere in a stack. */
const PLACE = /_next\/static\/chunks\/[\w~-]+\.js:\d+:\d+/g;

export function reportError(error: unknown): void {
  try {
    const { name, message, stack } =
      error instanceof Error ? error : { name: "Error", message: String(error), stack: "" };
    const text = `${name}: ${message}`;
    const seen = reported.has(text) || reported.size >= MOST_PER_VISIT;
    // Leaving a page cancels its requests; that breaks nothing.
    const ours = !NOT_OURS.some((pattern) => pattern.test(message) || pattern.test(stack ?? ""));
    if (apiBaseUrl === null || seen || !ours || name === "AbortError") return;
    reported.add(text);

    const digest = (error as { digest?: unknown } | null)?.digest;
    const reactCode = /^Minified React error #(\d+)/.exec(message)?.[1];
    // One car or one showroom counts as its list: the API knows pages, not cars.
    const page = window.location.pathname.replace(/^(\/cars|\/showrooms)\/.+/, "$1");
    void fetch(`${apiBaseUrl}/v1/app-errors`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: name,
        page: PAGES.includes(page) ? page : "other",
        places: (stack?.match(PLACE) ?? []).slice(0, 10),
        reactCode: reactCode === undefined ? undefined : Number(reactCode),
        digest: typeof digest === "string" ? digest : undefined,
      }),
      keepalive: true, // still sent when they leave the broken page at once
    }).catch(() => undefined);
  } catch {
    // Reporting must not break the page a second time.
  }
}
