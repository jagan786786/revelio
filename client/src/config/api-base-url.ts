import { resolveApiUrl } from "./api-url";

/** The FairQuote API (`backend/`): every price, place and quote in the app comes from it. */
export const apiBaseUrl: string = resolveApiUrl({
  url: process.env.NEXT_PUBLIC_FAIRQUOTE_API_URL,
  production: process.env.NODE_ENV === "production",
});
