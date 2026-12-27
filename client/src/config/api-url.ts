/**
 * Where the app gets its prices from: the FairQuote API, always. There is no sample data to fall back
 * on. On a developer's own computer the address may be left out; a build has to be told.
 *
 * Used by next.config.ts, which stops the build, and by config/api-base-url.ts.
 */
type Settings = {
  /** NEXT_PUBLIC_FAIRQUOTE_API_URL */
  url: string | undefined;
  production: boolean;
};

const ON_THIS_COMPUTER = "http://localhost:8080";
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/** The API's address without a trailing slash. Throws when it can't be right. */
export function resolveApiUrl({ url, production }: Settings): string {
  const address = url?.trim() ?? "";
  if (address === "") {
    if (!production) return ON_THIS_COMPUTER;
    throw new Error(
      "NEXT_PUBLIC_FAIRQUOTE_API_URL is not set, so this build would have no prices to show. " +
        "Set it to the API's address.",
    );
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
