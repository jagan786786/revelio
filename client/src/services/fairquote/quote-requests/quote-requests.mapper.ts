import { toPaise, toRupees } from "../http/money";
import type { FairPriceInput } from "../pricing/pricing.types";
import type {
  DealerRequest,
  DealerRequestDetail,
  Quotation,
  QuotationVersion,
  QuoteRequest,
  QuoteRequestSummary,
} from "./quote-requests.types";

type ApiPurchase = Omit<FairPriceInput, "payment"> & { paymentMode: FairPriceInput["payment"] };

export type ApiVersion = {
  version: number;
  charges: { code: string; amountPaise: number }[];
  benefits: { kind: string; description: string; valuePaise: number; conditions: string | null }[];
  waitingDays: number | null;
  validUntil: string;
  payablePaise: number;
  createdAt: string;
  audit?: { totals: { overchargePaise: number }; missing: { label: string }[] } | null;
};
export type ApiRequestSummary = Omit<QuoteRequestSummary, "payment"> & ApiPurchase;
export type ApiQuoteRequest = ApiRequestSummary &
  Pick<QuoteRequest, "chosen"> & {
    branches: (Omit<QuoteRequest["branches"][number], "versions"> & { versions: ApiVersion[] })[];
  };
export type ApiDealerRequest = Omit<DealerRequest, "payment" | "current"> &
  ApiPurchase & {
    current: { version: number; payablePaise: number; validUntil: string } | null;
  };
export type ApiDealerRequestDetail = ApiDealerRequest & {
  branchId: string;
  versions: ApiVersion[];
};

const toVersion = (api: ApiVersion): QuotationVersion => ({
  version: api.version,
  charges: api.charges.map(({ code, amountPaise }) => ({
    code: code as Quotation["charges"][number]["code"],
    amount: toRupees(amountPaise),
  })),
  benefits: api.benefits.map(({ kind, valuePaise, description, conditions }) => ({
    kind: kind as Quotation["benefits"][number]["kind"],
    description,
    conditions,
    value: toRupees(valuePaise),
  })),
  waitingDays: api.waitingDays,
  validUntil: api.validUntil,
  payable: toRupees(api.payablePaise),
  createdAt: api.createdAt,
  check: api.audit
    ? {
        overcharge: toRupees(api.audit.totals.overchargePaise),
        missing: api.audit.missing.map((charge) => charge.label),
      }
    : null,
});

export const toSummary = ({ paymentMode, ...api }: ApiRequestSummary): QuoteRequestSummary => ({
  ...api,
  payment: paymentMode,
});

export const toQuoteRequest = ({ chosen, branches, ...api }: ApiQuoteRequest): QuoteRequest => ({
  ...toSummary(api),
  chosen,
  branches: branches.map((branch) => ({ ...branch, versions: branch.versions.map(toVersion) })),
});

export const toDealerRequest = ({
  paymentMode,
  current,
  ...api
}: ApiDealerRequest): DealerRequest => ({
  ...api,
  payment: paymentMode,
  current: current && {
    version: current.version,
    validUntil: current.validUntil,
    payable: toRupees(current.payablePaise),
  },
});

export const toDealerRequestDetail = ({
  versions,
  branchId,
  ...api
}: ApiDealerRequestDetail): DealerRequestDetail => ({
  ...toDealerRequest(api),
  branchId,
  versions: versions.map(toVersion),
});

/** No total: the API works it out from these. */
export const fromQuotation = ({ charges, benefits, ...rest }: Quotation) => ({
  ...rest,
  charges: charges.map(({ code, amount }) => ({ code, amountPaise: toPaise(amount) })),
  benefits: benefits.map(({ value, ...benefit }) => ({ ...benefit, valuePaise: toPaise(value) })),
});
