import { resolveApiUrl } from "./api-url";

/**
 * The FairQuote API (`backend/`), or null for the built-in demo data, which a production build has
 * to ask for (api-url.ts).
 */
export const apiBaseUrl: string | null = resolveApiUrl({
  url: process.env.NEXT_PUBLIC_FAIRQUOTE_API_URL,
  demo: process.env.NEXT_PUBLIC_FAIRQUOTE_DEMO,
  production: process.env.NODE_ENV === "production",
});
