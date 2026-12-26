type Fetch = typeof fetch;

/** Returns the signed-in buyer's short-lived session token, or null when signed out. */
export type TokenProvider = () => Promise<string | null>;

/** The API's way of saying "are you sure?": send it again with `confirmUnusual`. */
export const isUnusualAmount = (error: unknown): error is FairQuoteApiError =>
  error instanceof FairQuoteApiError && error.code === "unusual_amount";

/** An API error with the problem+json detail, which is written for the buyer to read. */
export class FairQuoteApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(message);
    this.name = "FairQuoteApiError";
  }
}

/** A request bound to the API's base URL and the session token. */
export type ApiRequest = <T>(path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type RequestOptions = {
  /** GET without a body, POST with one, unless set. */
  method?: HttpMethod;
  headers?: Record<string, string>;
};

/** One request, any method: auth header, JSON body and problem+json errors in one place. */
async function requestJson<T>(
  fetchImpl: Fetch,
  url: string,
  getToken?: TokenProvider,
  body?: unknown,
  options: RequestOptions = {},
): Promise<T> {
  const method = options.method ?? (body === undefined ? "GET" : "POST");
  // The session token goes with every call, so the API knows who's asking (per-user limits,
  // saved data). It's a bearer token, never a cookie, so other sites can't send it for us.
  const token = getToken ? await getToken() : null;
  const headers: Record<string, string> = { ...options.headers, accept: "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  let response: Response;
  try {
    response = await fetchImpl(
      url,
      body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) },
    );
  } catch {
    throw new FairQuoteApiError(
      "We couldn’t reach FairQuote. Check your connection.",
      0,
      undefined,
    );
  }
  if (response.status === 204) return undefined as T;
  if (response.ok) {
    // A download (CSV) comes as it is.
    const text = response.headers.get("content-type")?.startsWith("text/") ?? false;
    return (text ? await response.text() : await response.json()) as T;
  }

  let detail = "Something went wrong on our side. Please try again.";
  let code: string | undefined;
  try {
    const problem = (await response.json()) as { detail?: string; code?: string };
    if (response.status < 500 && problem.detail) detail = problem.detail;
    code = problem.code;
  } catch {
    // Not problem+json (a proxy error page, say): keep the generic message.
  }
  throw new FairQuoteApiError(detail, response.status, code);
}
export function createRequest(
  baseUrl: string,
  fetchImpl: Fetch = (...args) => fetch(...args),
  getToken?: TokenProvider,
) {
  /** Every call goes through here: one place for the base URL, token and errors. */
  const request: ApiRequest = (path, body, options) =>
    requestJson(fetchImpl, `${baseUrl}${path}`, getToken, body, options);
  return request;
}
export const needsApi = (what: string) => new Error(`Connect the FairQuote API to ${what}.`);
