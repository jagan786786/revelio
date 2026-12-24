import { apiBaseUrl } from "@/config/api-base-url";

/**
 * Tells the API that a page broke here, so that someone finds out (backend `app-errors`: log,
 * metrics, on-call email). Sends what broke and on which page: no name, no account, no query. The
 * API takes out anything that looks like an email address or a phone number.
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

export function reportError(error: unknown): void {
  try {
    const { name, message, stack } =
      error instanceof Error ? error : { name: "Thrown", message: String(error), stack: undefined };
    const digest = (error as { digest?: unknown } | null)?.digest;
    const text = `${name}: ${message}`;
    const seen = reported.has(text) || reported.size >= MOST_PER_VISIT;
    // Leaving a page cancels its requests; that breaks nothing.
    const ours = !NOT_OURS.some((pattern) => pattern.test(message) || pattern.test(stack ?? ""));
    if (apiBaseUrl === null || seen || !ours || name === "AbortError") return;
    reported.add(text);
    void fetch(`${apiBaseUrl}/v1/app-errors`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: text.slice(0, 300),
        path: window.location.pathname,
        stack: stack?.slice(0, 2_000),
        digest: typeof digest === "string" ? digest : undefined,
      }),
      keepalive: true, // still sent when they leave the broken page at once
    }).catch(() => undefined);
  } catch {
    // Reporting must not break the page a second time.
  }
}
