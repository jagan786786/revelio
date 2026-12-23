/**
 * API CLIENT: HTTP calls to the FairQuote API (`backend/`). It turns the API's JSON (money in integer
 * paise) into the same `FairPrice` the demo calculation produces, so no page changes
 * when prices go live.
 */
import type { Permission } from "@/lib/permissions";
import type { Role } from "@/lib/roles";
import { sampleQuoteLines } from "./demo/demo-data";
import type {
  CarVariant,
  Enquiry,
  EnquiryReceipt,
  FairPrice,
  FairPriceInput,
  NewEnquiry,
  NewExShowroomPrice,
  NewShowroomOffer,
  PriceLine,
  PublishedExShowroomPrice,
  PublishedShowroomOffer,
  QuoteCheck,
  ShowroomComparison,
} from "./models";
import { createAdminApi } from "./admin-api";
import {
  createAdminToolsApi,
  toApiQuoteFields,
  toRulesInForce,
  type ApiRulesInForce,
} from "./admin-tools-api";
import type { Confirmation, RulesInForce } from "./admin-models";
import { createMeApi } from "./me-api";
import {
  toEnquiry,
  toEnquiryReceipt,
  toShowroomComparison,
  type ApiEnquiry,
  type ApiEnquiryReceipt,
  type ApiShowroomComparison,
} from "./showroom-mappers";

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
/** GET /v1/me: who the API says we are, and what this session may do. */
export type ApiMe = {
  userId: string;
  role: Role;
  sessionId: string | null;
  permissions: Permission[];
};

/** The API's way of saying "are you sure?": send it again with `confirmUnusual`. */
export const isUnusualAmount = (error: unknown): error is FairQuoteApiError =>
  error instanceof FairQuoteApiError && error.code === "unusual_amount";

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

/** A request bound to the API's base URL and the session token. */
export type ApiRequest = <T>(path: string, body?: unknown, options?: RequestOptions) => Promise<T>;

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type RequestOptions = {
  /** GET without a body, POST with one, unless set. */
  method?: HttpMethod;
  headers?: Record<string, string>;
};

/** One request, any method: auth header, JSON body and problem+json errors in one place. */
async function requestJson<T>(
  fetchImpl: Fetch,
  url: string,
  getToken?: TokenProvider,
  body?: unknown,
  options: RequestOptions = {},
): Promise<T> {
  const method = options.method ?? (body === undefined ? "GET" : "POST");
  // The session token goes with every call, so the API knows who's asking (per-user limits,
  // saved data). It's a bearer token, never a cookie, so other sites can't send it for us.
  const token = getToken ? await getToken() : null;
  const headers: Record<string, string> = { ...options.headers, accept: "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  let response: Response;
  try {
    response = await fetchImpl(
      url,
      body === undefined ? { method, headers } : { method, headers, body: JSON.stringify(body) },
    );
  } catch {
    throw new FairQuoteApiError(
      "We couldn’t reach FairQuote. Check your connection.",
      0,
      undefined,
    );
  }
  if (response.status === 204) return undefined as T;
  if (response.ok) return (await response.json()) as T;

  let detail = "Something went wrong on our side. Please try again.";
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

/** The API's audit, as JSON (money in paise). */
type ApiQuoteAudit = {
  lines: { code: string; overchargePaise: number }[];
  /** The fair price the lines were checked against, whole. */
  fairPrice: ApiFairPrice;
};

const AUDIT_CODES = new Set([
  "ex_showroom",
  "road_tax",
  "road_safety_cess",
  "registration",
  "hsrp",
  "smart_card",
  "tcs",
  "hypothecation",
  "insurance",
  "accessories",
  "handling",
  "extended_warranty",
]);

/** App line id ("road-tax" or "road_tax") → the API's line code, or null if it has none. */
export function toAuditCode(lineId: string): string | null {
  const code = lineId.replace(/-/g, "_");
  return AUDIT_CODES.has(code) ? code : null;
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
    fairHigh: insuranceHigh,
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
  /** Every call goes through here: one place for the base URL, token and errors. */
  const request: ApiRequest = (path, body, options) =>
    requestJson(fetchImpl, `${baseUrl}${path}`, getToken, body, options);

  return {
    ...createAdminApi(request),
    ...createAdminToolsApi(request),
    ...createMeApi(request),

    /** Who the API thinks the caller is. 401 when the session isn't accepted. */
    async getMe(): Promise<ApiMe> {
      return requestJson<ApiMe>(fetchImpl, `${baseUrl}/v1/me`, getToken);
    },

    /** What today's prices in a state are worked out from. */
    async getRulesInForce(stateCode: string): Promise<RulesInForce> {
      const url = `${baseUrl}/v1/tax-rules?stateCode=${encodeURIComponent(stateCode)}`;
      return toRulesInForce(await requestJson<ApiRulesInForce>(fetchImpl, url, getToken));
    },

    async listVariants(): Promise<CarVariant[]> {
      const body = await requestJson<{ data: ApiVariant[] }>(
        fetchImpl,
        `${baseUrl}/v1/variants`,
        getToken,
      );
      return body.data.map((variant) => toVariant(variant));
    },

    /**
     * Sends the buyer's quote for the server's line-by-line audit. Everything but the dealer's
     * amounts comes from the answer (fair range, lines, verdicts, date), so a price that changed
     * since the page loaded can't leave half of the old one on screen.
     */
    async auditQuote(quote: QuoteCheck): Promise<QuoteCheck> {
      const audited = quote.lines.filter((line) => toAuditCode(line.id) !== null);
      const body = await requestJson<ApiQuoteAudit>(
        fetchImpl,
        `${baseUrl}/v1/quote-audits`,
        getToken,
        {
          variantId: quote.fair.variantId,
          pincode: quote.fair.pincode,
          ownerType: quote.fair.ownerType,
          paymentMode: quote.fair.payment,
          lines: audited.map((line) => ({
            code: toAuditCode(line.id),
            amountPaise: Math.round(line.dealerAmount * 100),
          })),
        },
      );
      const fair = toFairPrice(body.fairPrice, quote.fair.pincode);
      const quoted = new Map(quote.lines.map((line) => [toAuditCode(line.id), line]));
      const overcharge = new Map(
        body.lines.map((line) => [line.code, toRupees(line.overchargePaise)]),
      );
      const auditedLine = (line: PriceLine): PriceLine => {
        const code = toAuditCode(line.id);
        return {
          ...line,
          // Nothing quoted for a charge that is new since the page loaded.
          dealerAmount: quoted.get(code)?.dealerAmount ?? 0,
          overcharge: (code && overcharge.get(code)) || 0,
        };
      };
      const known = new Set(fair.lines.map((line) => toAuditCode(line.id)));
      return {
        fair,
        lines: [
          ...fair.lines.map(auditedLine),
          // Quoted, but no longer a charge on this purchase: nothing is due.
          ...quote.lines
            .filter((line) => line.dealerAmount > 0 && !known.has(toAuditCode(line.id)))
            .map((line) => auditedLine({ ...line, fairAmount: 0 })),
        ],
      };
    },

    /** Admin only: the API answers 403 unless the session's role is admin. */
    async publishExShowroomPrice(
      price: NewExShowroomPrice,
      options: Partial<Confirmation> = {},
    ): Promise<PublishedExShowroomPrice> {
      const body = await requestJson<{
        id: number;
        variantId: string;
        stateCode: string;
        amountPaise: number;
        validFrom: string;
        supersededId: number | null;
      }>(fetchImpl, `${baseUrl}/v1/admin/ex-showroom-prices`, getToken, {
        variantId: price.variantId,
        stateCode: price.stateCode,
        amountPaise: Math.round(price.amountRupees * 100),
        effectiveFrom: price.effectiveFrom,
        source: price.source,
        sourceUrl: price.sourceUrl,
        confirmUnusual: options.confirmUnusual ?? false,
        reviewedWarning: options.reviewedWarning,
      });
      return {
        id: body.id,
        variantId: body.variantId,
        stateCode: body.stateCode,
        amountRupees: toRupees(body.amountPaise),
        validFrom: body.validFrom,
        supersededId: body.supersededId,
      };
    },

    /** Showrooms near a pincode, lowest price first, incomplete quotes last. Public: no sign-in needed. */
    async compareShowrooms(
      params: FairPriceInput & { radiusKm: number },
      variant: CarVariant,
    ): Promise<ShowroomComparison> {
      const query = new URLSearchParams({
        variantId: params.variantId,
        pincode: params.pincode,
        ownerType: params.ownerType,
        paymentMode: params.payment,
        radiusKm: String(params.radiusKm),
        sort: "price",
      });
      const body = await requestJson<ApiShowroomComparison>(
        fetchImpl,
        `${baseUrl}/v1/showrooms?${query}`,
        getToken,
      );
      return toShowroomComparison(body, variant);
    },

    /**
     * Sends an enquiry. `idempotencyKey` is made once per form, so a retry or a double click
     * sends the same key and the API stores one enquiry.
     */
    async sendEnquiry(enquiry: NewEnquiry, idempotencyKey: string): Promise<EnquiryReceipt> {
      const body = await requestJson<ApiEnquiryReceipt>(
        fetchImpl,
        `${baseUrl}/v1/enquiries`,
        getToken,
        // Only sent after the buyer ticked the consent box (the form requires it).
        { ...enquiry, consent: true },
        { headers: { "idempotency-key": idempotencyKey } },
      );
      return toEnquiryReceipt(body);
    },

    /** The signed-in buyer's own enquiries, newest first. */
    async listMyEnquiries(): Promise<Enquiry[]> {
      const body = await requestJson<{ data: ApiEnquiry[] }>(
        fetchImpl,
        `${baseUrl}/v1/enquiries`,
        getToken,
      );
      return body.data.map(toEnquiry);
    },

    /** Admin (offers:publish): record a showroom's quote. Rupees in, paise to the API. */
    async publishShowroomOffer(
      offer: NewShowroomOffer,
      options: { confirmUnusual?: boolean } = {},
    ): Promise<PublishedShowroomOffer> {
      return requestJson<PublishedShowroomOffer>(
        fetchImpl,
        `${baseUrl}/v1/admin/showroom-offers`,
        getToken,
        {
          showroomId: offer.showroomId,
          variantId: offer.variantId,
          effectiveFrom: offer.effectiveFrom,
          ...toApiQuoteFields(offer),
          confirmUnusual: options.confirmUnusual ?? false,
        },
      );
    },

    async getFairPrice(input: FairPriceInput): Promise<FairPrice> {
      const query = new URLSearchParams({
        variantId: input.variantId,
        pincode: input.pincode,
        ownerType: input.ownerType,
        paymentMode: input.payment,
      });
      const body = await requestJson<ApiFairPrice>(
        fetchImpl,
        `${baseUrl}/v1/fair-price?${query}`,
        getToken,
      );
      return toFairPrice(body, input.pincode);
    },
  };
}
