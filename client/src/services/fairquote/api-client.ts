/**
 * API CLIENT: HTTP calls to the FairQuote API (`backend/`). It turns the API's JSON (money in integer
 * paise) into the same `FairPrice` the demo calculation produces, so no page changes
 * when prices go live.
 */
import { sampleQuoteLines } from "./demo/demo-data";
import type { CarVariant, FairPrice, FairPriceInput, PriceLine } from "./models";

type ApiVariant = {
  id: string;
  brand: string;
  model: string;
  name: string;
  displayName: string;
};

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

type Fetch = typeof fetch;

/** Returns the signed-in buyer's short-lived session token, or null when signed out. */
export type TokenProvider = () => Promise<string | null>;

/** The caller as the API sees them (GET /v1/me). */
export type ApiMe = { userId: string; role: "admin" | "user"; sessionId: string | null };

/** An API error with the problem+json detail, which is written for the buyer to read. */
export class FairQuoteApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(message);
    this.name = "FairQuoteApiError";
  }
}

const toRupees = (paise: number) => Math.round(paise / 100);

async function getJson<T>(fetchImpl: Fetch, url: string, getToken?: TokenProvider): Promise<T> {
  // The session token goes with every call, so the API knows who's asking (per-user limits,
  // saved data). It's a bearer token, never a cookie, so other sites can't send it for us.
  const token = getToken ? await getToken() : null;
  const headers: Record<string, string> = { accept: "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetchImpl(url, { headers });
  } catch {
    throw new FairQuoteApiError(
      "We couldn’t reach FairQuote. Check your connection.",
      0,
      undefined,
    );
  }
  if (response.ok) return (await response.json()) as T;

  let detail = "We couldn’t calculate this price. Please try again.";
  let code: string | undefined;
  try {
    const problem = (await response.json()) as { detail?: string; code?: string };
    if (response.status < 500 && problem.detail) detail = problem.detail;
    code = problem.code;
  } catch {
    // Not problem+json (a proxy error page, say): keep the generic message.
  }
  throw new FairQuoteApiError(detail, response.status, code);
}

/** Buyer-facing explanations, keyed by API component; ids match the demo quote's lines. */
const LINE_FOR_COMPONENT: Record<string, string> = {
  ex_showroom: "ex-showroom",
  road_tax: "road-tax",
  registration: "registration",
  hsrp: "registration",
  smart_card: "registration",
  tcs: "tcs",
  hypothecation: "hypothecation",
};

function explanationFor(component: string, basis: string): string {
  if (component === "road_safety_cess") {
    return "A one-time state cess collected with registration. It is the same at every showroom.";
  }
  const lineId = LINE_FOR_COMPONENT[component];
  const template = sampleQuoteLines.find((line) => line.id === lineId);
  return template?.explanation ?? basis;
}

export function toVariant(api: ApiVariant, exShowroom = 0): CarVariant {
  return {
    id: api.id,
    brand: api.brand,
    model: api.model,
    variant: api.name,
    name: api.displayName,
    exShowroom,
  };
}

/** Maps the API's answer onto the app's `FairPrice`, keeping the dealer add-ons at ₹0 fair. */
export function toFairPrice(api: ApiFairPrice, pincode: string): FairPrice {
  const exShowroomLine = api.fixed.lines.find((line) => line.component === "ex_showroom");
  const exShowroom = exShowroomLine ? toRupees(exShowroomLine.amountPaise) : 0;
  const insuranceLow = toRupees(api.insurance.lowPaise);
  const insuranceHigh = toRupees(api.insurance.highPaise);

  const fixedLines: PriceLine[] = api.fixed.lines.map((line) => {
    const amount = toRupees(line.amountPaise);
    return {
      id: line.component,
      label: line.label,
      dealerAmount: amount,
      fairAmount: amount,
      bucket: "fixed",
      source: `${line.source} · ${line.basis}`,
      explanation: explanationFor(line.component, line.basis),
    };
  });

  const insuranceTemplate = sampleQuoteLines.find((line) => line.id === "insurance");
  const insuranceLine: PriceLine = {
    id: "insurance",
    label: insuranceTemplate?.label ?? "Insurance",
    dealerAmount: insuranceHigh,
    fairAmount: insuranceLow,
    bucket: "range",
    source: api.insurance.source,
    explanation:
      insuranceTemplate?.explanation ?? "Comprehensive insurance is a market price: shop around.",
    whatToSay: insuranceTemplate?.whatToSay,
  };

  // The API prices what the law and the manufacturer fix; dealer add-ons are refusable.
  const optionalLines = sampleQuoteLines
    .filter((line) => line.bucket === "optional")
    .map((line) => ({ ...line, dealerAmount: 0, fairAmount: 0 }));

  return {
    variantId: api.variant.id,
    pincode,
    ownerType: api.ownerType,
    payment: api.paymentMode,
    variant: toVariant(api.variant, exShowroom),
    fixedTotal: toRupees(api.fixed.totalPaise),
    fairLow: toRupees(api.onRoad.lowPaise),
    fairHigh: toRupees(api.onRoad.highPaise),
    insuranceLow,
    insuranceHigh,
    lines: [...fixedLines, insuranceLine, ...optionalLines],
    sourceNote: `FairQuote API · ${api.location.locality}, ${api.location.rtoCode} · as of ${api.asOf}`,
  };
}

export function createLiveApi(
  baseUrl: string,
  fetchImpl: Fetch = (...args) => fetch(...args),
  getToken?: TokenProvider,
) {
  return {
    /** Who the API thinks the caller is. 401 when the session isn't accepted. */
    async getMe(): Promise<ApiMe> {
      return getJson<ApiMe>(fetchImpl, `${baseUrl}/v1/me`, getToken);
    },

    async listVariants(): Promise<CarVariant[]> {
      const body = await getJson<{ data: ApiVariant[] }>(
        fetchImpl,
        `${baseUrl}/v1/variants`,
        getToken,
      );
      return body.data.map((variant) => toVariant(variant));
    },

    async getFairPrice(input: FairPriceInput): Promise<FairPrice> {
      const query = new URLSearchParams({
        variantId: input.variantId,
        pincode: input.pincode,
        ownerType: input.ownerType,
        paymentMode: input.payment,
      });
      const body = await getJson<ApiFairPrice>(
        fetchImpl,
        `${baseUrl}/v1/fair-price?${query}`,
        getToken,
      );
      return toFairPrice(body, input.pincode);
    },
  };
}
