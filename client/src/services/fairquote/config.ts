/**
 * Where prices come from. With `NEXT_PUBLIC_FAIRQUOTE_API_URL` set, the fair price comes
 * from the FairQuote API (`backend/`); without it the app runs on the built-in demo data.
 */
const rawApiUrl = process.env.NEXT_PUBLIC_FAIRQUOTE_API_URL?.trim() ?? "";

export const apiBaseUrl: string | null = rawApiUrl ? rawApiUrl.replace(/\/+$/, "") : null;

export const isLiveApi = (): boolean => apiBaseUrl !== null;
