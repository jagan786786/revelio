/** What is measured. The names are an interface: dashboards and alerts outside use them. */
export const REQUESTS = "fairquote_http_requests_total";
export const REQUEST_SECONDS = "fairquote_http_request_seconds";
export const POOL_WAIT_SECONDS = "fairquote_db_pool_wait_seconds";
/** Pages that broke in a browser, as the app reported them. */
export const APP_ERRORS = "fairquote_app_errors_total";
/** What the daily comparison of the market figures found: missed events, months that differed. */
export const MARKET_CORRECTIONS = "fairquote_market_corrections_total";
/** Requests counted by this process alone because the shared count (Redis) didn't answer. */
export const LIMIT_FALLBACKS = "fairquote_rate_limit_fallback_total";
export const JOBS = "fairquote_jobs_total";
