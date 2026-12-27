import { toRulesInForce, type ApiRulesInForce } from "./rules.mapper";
import { toVariant, type ApiVariant } from "../catalogue/catalogue.mapper";
import { toPaise, toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import { toFairPrice } from "./pricing.mapper";
import type {
  BudgetMatches,
  FairPrice,
  FairPriceInput,
  Purchase,
  RulesInForce,
} from "./pricing.types";

type ApiFixedLine = {
  component: string;
  label: string;
  amountPaise: number;
  basis: string;
  source: string;
};

export type ApiFairPrice = {
  variant: ApiVariant;
  location: {
    pincode: string;
    locality: string;
    /** Null: not known yet; the state's own rules were used. */
    rtoCode: string | null;
    stateName: string;
  };
  asOf: string;
  ownerType: FairPriceInput["ownerType"];
  paymentMode: FairPriceInput["payment"];
  fixed: { lines: ApiFixedLine[]; totalPaise: number };
  insurance: { lowPaise: number; highPaise: number; source: string };
  onRoad: { lowPaise: number; highPaise: number };
};

type ApiBudgetMatches = {
  asOf: string;
  data: {
    variant: ApiVariant;
    onRoad: { lowPaise: number; highPaise: number };
    fit: "full" | "partial";
    priceFrom: string;
  }[];
};

export function createPricingApi(request: ApiRequest) {
  return {
    /** What today's prices in a state are worked out from. */
    async getRulesInForce(stateCode: string): Promise<RulesInForce> {
      const url = `/v1/tax-rules?stateCode=${encodeURIComponent(stateCode)}`;
      return toRulesInForce(await request<ApiRulesInForce>(url));
    },

    /** Cars whose on-road price is, or may be, within a budget (rupees); cheapest first. */
    async matchBudget(budget: number, purchase: Purchase): Promise<BudgetMatches> {
      const query = new URLSearchParams({
        budgetPaise: String(toPaise(budget)),
        pincode: purchase.pincode,
        ownerType: purchase.ownerType,
        paymentMode: purchase.payment,
      });
      const body = await request<ApiBudgetMatches>(`/v1/budget-matches?${query}`);
      return {
        asOf: body.asOf,
        matches: body.data.map(({ variant, onRoad, fit, priceFrom }) => ({
          variant: toVariant(variant),
          fairLow: toRupees(onRoad.lowPaise),
          fairHigh: toRupees(onRoad.highPaise),
          partial: fit === "partial",
          priceFrom,
        })),
      };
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
