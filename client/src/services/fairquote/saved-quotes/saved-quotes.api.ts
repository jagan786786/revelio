import type { ApiRequest } from "../http/request";
import type { QuoteCheck } from "../quote-audit/quote-audit.types";
import {
  toQuoteBody,
  toSavedQuote,
  toSavedQuoteSummary,
  type ApiSavedQuote,
  type ApiSavedQuoteSummary,
} from "./saved-quotes.mapper";
import type { QuoteDetails, SavedQuote, SavedQuotesPage } from "./saved-quotes.types";

const one = (id: string) => `/v1/saved-quotes/${encodeURIComponent(id)}`;

export function createSavedQuotesApi(request: ApiRequest) {
  return {
    async listSavedQuotes(after: string | null): Promise<SavedQuotesPage> {
      const query = after ? `?after=${encodeURIComponent(after)}` : "";
      const body = await request<{ data: ApiSavedQuoteSummary[]; nextAfter: string | null }>(
        `/v1/saved-quotes${query}`,
      );
      return { quotes: body.data.map(toSavedQuoteSummary), nextAfter: body.nextAfter };
    },

    /** `version` null = the current one. */
    async getSavedQuote(id: string, version: number | null): Promise<SavedQuote> {
      const query = version === null ? "" : `?version=${String(version)}`;
      return toSavedQuote(await request<ApiSavedQuote>(`${one(id)}${query}`));
    },

    /** The same key again is the same quote, so a retry can't save it twice. */
    async saveQuote(check: QuoteCheck, details: QuoteDetails, key: string): Promise<SavedQuote> {
      const body = toQuoteBody(check, details);
      const headers = { "idempotency-key": key };
      return toSavedQuote(await request<ApiSavedQuote>("/v1/saved-quotes", body, { headers }));
    },

    /** The version after `expectedVersion`; refused if there is a newer one already. */
    async reviseQuote(
      id: string,
      expectedVersion: number,
      check: QuoteCheck,
      details: QuoteDetails,
    ): Promise<SavedQuote> {
      const body = { ...toQuoteBody(check, details), expectedVersion };
      return toSavedQuote(await request<ApiSavedQuote>(`${one(id)}/versions`, body));
    },

    removeSavedQuote(id: string): Promise<void> {
      return request<void>(one(id), undefined, { method: "DELETE" });
    },
  };
}
