/**
 * Where the app gets its prices from, worked out from the environment. In production it is the
 * FairQuote API: a build without its address would show made-up prices to real buyers, so it is
 * refused. The demo can still be built, by asking for it by name.
 *
 * Used by next.config.ts, which stops the build, and by services/fairquote/config.ts.
 */
type Settings = {
  /** NEXT_PUBLIC_FAIRQUOTE_API_URL */
  url: string | undefined;
  /** NEXT_PUBLIC_FAIRQUOTE_DEMO: "true" = built-in sample data, on purpose. */
  demo: string | undefined;
  production: boolean;
};

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/** The API's address without a trailing slash, or null for the demo. Throws when it can't be right. */
export function resolveApiUrl({ url, demo, production }: Settings): string | null {
  const address = url?.trim() ?? "";
  if (address === "") {
    if (production && demo?.trim() !== "true") {
      throw new Error(
        "NEXT_PUBLIC_FAIRQUOTE_API_URL is not set, so this build would show sample prices as if " +
          "they were real. Set it to the API's address, or set NEXT_PUBLIC_FAIRQUOTE_DEMO=true " +
          "to build the demo on purpose.",
      );
    }
    return null;
  }
  const parsed = URL.canParse(address) ? new URL(address) : null;
  if (!parsed || !["http:", "https:"].includes(parsed.protocol)) {
    throw new Error(`NEXT_PUBLIC_FAIRQUOTE_API_URL isn't a web address: "${address}".`);
  }
  // Browsers block an http API on an https page, and the session token would travel in the clear.
  if (production && parsed.protocol !== "https:" && !LOCAL_HOSTS.includes(parsed.hostname)) {
    throw new Error(`NEXT_PUBLIC_FAIRQUOTE_API_URL has to be https in production: "${address}".`);
  }
  return address.replace(/\/+$/, "");
}
