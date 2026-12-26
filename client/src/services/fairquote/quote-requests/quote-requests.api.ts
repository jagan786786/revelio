import type { Page } from "../admin/admin.types";
import type { ApiRequest } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import {
  fromQuotation,
  toDealerRequest,
  toDealerRequestDetail,
  toQuoteRequest,
  toSummary,
  type ApiDealerRequest,
  type ApiDealerRequestDetail,
  type ApiQuoteRequest,
  type ApiRequestSummary,
} from "./quote-requests.mapper";
import type {
  DealerRequest,
  DealerRequestDetail,
  EligibleBranch,
  NewQuoteRequest,
  Quotation,
  QuoteRequest,
  QuoteRequestSummary,
  QuoteSelection,
} from "./quote-requests.types";

type Listed<T> = { data: T[]; nextAfter: string | null };
const mine = "/v1/quote-requests";
const one = (id: string) => `${mine}/${encodeURIComponent(id)}`;
const thread = (id: string) => `/v1/dealer/requests/${encodeURIComponent(id)}`;
const from = (after: string | null) => (after ? `?after=${encodeURIComponent(after)}` : "");

export function createQuoteRequestsApi(request: ApiRequest) {
  return {
    async findEligibleBranches({
      variantId,
      pincode,
    }: Pick<FairPriceInput, "variantId" | "pincode">): Promise<EligibleBranch[]> {
      const query = new URLSearchParams({ variantId, pincode });
      return (await request<{ data: EligibleBranch[] }>(`${mine}/branches?${query}`)).data;
    },

    async askShowrooms({ payment, ...input }: NewQuoteRequest, key: string): Promise<QuoteRequest> {
      const headers = { "idempotency-key": key };
      const body = { ...input, paymentMode: payment };
      return toQuoteRequest(await request<ApiQuoteRequest>(mine, body, { headers }));
    },

    async listQuoteRequests(after: string | null): Promise<Page<QuoteRequestSummary, string>> {
      const body = await request<Listed<ApiRequestSummary>>(`${mine}${from(after)}`);
      return { items: body.data.map(toSummary), nextAfter: body.nextAfter };
    },
    async getQuoteRequest(id: string): Promise<QuoteRequest> {
      return toQuoteRequest(await request<ApiQuoteRequest>(one(id)));
    },
    cancelQuoteRequest: (id: string) => request<void>(`${one(id)}/cancel`, {}),
    /** Only sent after the buyer ticked the consent box (the form requires it). */
    chooseQuotation: (id: string, selection: QuoteSelection) =>
      request<{ enquiryId: string }>(`${one(id)}/select`, { ...selection, consent: true }),

    async listBranchRequests(
      branchId: string,
      after: string | null,
    ): Promise<Page<DealerRequest, string>> {
      const path = `/v1/dealer/branches/${encodeURIComponent(branchId)}/requests${from(after)}`;
      const body = await request<Listed<ApiDealerRequest>>(path);
      return { items: body.data.map(toDealerRequest), nextAfter: body.nextAfter };
    },
    async getBranchRequest(id: string): Promise<DealerRequestDetail> {
      return toDealerRequestDetail(await request<ApiDealerRequestDetail>(thread(id)));
    },
    async sendQuotation(
      id: string,
      expectedVersion: number,
      quotation: Quotation,
    ): Promise<DealerRequestDetail> {
      const body = { expectedVersion, ...fromQuotation(quotation) };
      return toDealerRequestDetail(
        await request<ApiDealerRequestDetail>(`${thread(id)}/responses`, body),
      );
    },
    assignRequest: (id: string, membershipId: string | null) =>
      request<void>(`${thread(id)}/assignee`, { membershipId }, { method: "PUT" }),
  };
}
