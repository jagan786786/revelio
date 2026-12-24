import { toRulesInForce, type ApiRulesInForce } from "./rules.mapper";
import type { ApiVariant } from "../catalogue/catalogue.mapper";
import type { ApiRequest } from "../http/request";
import { toFairPrice } from "./pricing.mapper";
import type { RulesInForce, FairPrice, FairPriceInput } from "./pricing.types";

type ApiFixedLine = {
  component: string;
  label: string;
  amountPaise: number;
  basis: string;
  source: string;
};

export type ApiFairPrice = {
  variant: ApiVariant;
  location: { pincode: string; locality: string; rtoCode: string; rtoName: string };
  asOf: string;
  ownerType: FairPriceInput["ownerType"];
  paymentMode: FairPriceInput["payment"];
  fixed: { lines: ApiFixedLine[]; totalPaise: number };
  insurance: { lowPaise: number; highPaise: number; source: string };
  onRoad: { lowPaise: number; highPaise: number };
};

export function createPricingApi(request: ApiRequest) {
  return {
    /** What today's prices in a state are worked out from. */
    async getRulesInForce(stateCode: string): Promise<RulesInForce> {
      const url = `/v1/tax-rules?stateCode=${encodeURIComponent(stateCode)}`;
      return toRulesInForce(await request<ApiRulesInForce>(url));
    },

    async getFairPrice(input: FairPriceInput): Promise<FairPrice> {
      const query = new URLSearchParams({
        variantId: input.variantId,
        pincode: input.pincode,
        ownerType: input.ownerType,
        paymentMode: input.payment,
      });
      const body = await request<ApiFairPrice>(`/v1/fair-price?${query}`);
      return toFairPrice(body, input.pincode);
    },
  };
}
