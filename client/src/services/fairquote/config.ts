import { resolveApiUrl } from "@/config/api-url";

/**
 * Where prices come from: the FairQuote API (`backend/`). Without its address the app runs on
 * built-in demo data, which a production build has to ask for (config/api-url.ts).
 */
export const apiBaseUrl: string | null = resolveApiUrl({
  url: process.env.NEXT_PUBLIC_FAIRQUOTE_API_URL,
  demo: process.env.NEXT_PUBLIC_FAIRQUOTE_DEMO,
  production: process.env.NODE_ENV === "production",
});

export const isLiveApi = (): boolean => apiBaseUrl !== null;
