import type { Page } from "../admin/admin.types";
import { toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import type {
  DealerAccuracy,
  InsuranceComparison,
  InsuranceDetails,
  MarketCity,
  MarketDecision,
  MarketReview,
  MarketReviewStatus,
  MarketTrend,
  TrendParams,
} from "./market.types";

export type ApiTrend = {
  unit: "paise" | "days";
  ownerType: string | null;
  minDealers: number;
  asOf: string | null;
  periods: {
    month: string;
    inProgress: boolean;
    coverage: "published" | "insufficient";
    valuePaise?: number | null;
    days?: number | null;
    observations: number | null;
    dealers: number | null;
  }[];
};
type ApiInsurance = Omit<InsuranceComparison, "groups"> & {
  groups: (InsuranceDetails & {
    lowPaise: number;
    highPaise: number;
    observations: number;
    dealers: number;
  })[];
};
type ApiAccuracy = Omit<DealerAccuracy, "dealers"> & {
  data: (Omit<DealerAccuracy["dealers"][number], "medianDifference"> & {
    medianDifferencePaise: number;
  })[];
};
type ApiReview = Omit<MarketReview, "value" | "baseline" | "deviationPercent" | "payment"> & {
  valuePaise: number;
  baselinePaise: number;
  deviationBps: number;
  paymentMode: MarketReview["payment"];
};

/** A month we aren't told about stays null all the way to the screen: it is a gap, not ₹0. */
export const toMarketTrend = (api: ApiTrend): MarketTrend => ({
  unit: api.unit === "paise" ? "rupees" : "days",
  byPurchase: api.ownerType !== null,
  minDealers: api.minDealers,
  asOf: api.asOf,
  periods: api.periods.map(({ coverage: _coverage, valuePaise, days, ...period }) => ({
    ...period,
    value: typeof valuePaise === "number" ? toRupees(valuePaise) : (days ?? null),
  })),
});

const toReview = ({
  valuePaise,
  baselinePaise,
  deviationBps,
  paymentMode,
  ...review
}: ApiReview): MarketReview => ({
  ...review,
  payment: paymentMode,
  value: toRupees(valuePaise),
  baseline: toRupees(baselinePaise),
  deviationPercent: Math.round(deviationBps / 10) / 10,
});

export function createMarketApi(request: ApiRequest) {
  return {
    listMarketCities: async (): Promise<MarketCity[]> =>
      (await request<{ data: MarketCity[] }>("/v1/market/cities")).data,

    async getMarketTrend({ payment, ...params }: TrendParams): Promise<MarketTrend> {
      const query = new URLSearchParams({ ...params, paymentMode: payment });
      return toMarketTrend(await request<ApiTrend>(`/v1/market/trends?${query}`));
    },

    async getInsuranceComparison(city: string, variantId: string): Promise<InsuranceComparison> {
      const query = new URLSearchParams({ city, variantId });
      const { groups, ...rest } = await request<ApiInsurance>(`/v1/market/insurance?${query}`);
      return {
        ...rest,
        groups: groups.map(({ lowPaise, highPaise, ...group }) => ({
          ...group,
          low: toRupees(lowPaise),
          high: toRupees(highPaise),
        })),
      };
    },

    async getDealerAccuracy(city: string): Promise<DealerAccuracy> {
      const query = new URLSearchParams({ city });
      const { data, ...rest } = await request<ApiAccuracy>(`/v1/market/dealer-accuracy?${query}`);
      return {
        ...rest,
        dealers: data.map(({ medianDifferencePaise, ...dealer }) => ({
          ...dealer,
          medianDifference: toRupees(medianDifferencePaise),
        })),
      };
    },

    /** market:review */
    async listMarketReviews(
      status: MarketReviewStatus | null,
      after: string | null,
    ): Promise<Page<MarketReview, string>> {
      const query = new URLSearchParams();
      if (status) query.set("status", status);
      if (after) query.set("after", after);
      const body = await request<{ data: ApiReview[]; nextAfter: string | null }>(
        `/v1/admin/market/reviews${query.size > 0 ? `?${query}` : ""}`,
      );
      return { items: body.data.map(toReview), nextAfter: body.nextAfter };
    },

    decideMarketReview: (id: string, decision: MarketDecision): Promise<void> =>
      request<void>(`/v1/admin/market/reviews/${encodeURIComponent(id)}/decision`, decision),
  };
}
