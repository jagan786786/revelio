import type { CarPhoto } from "../browse/browse.types";
import type { RuleCharge, TaxRule } from "../pricing/pricing.types";
import { type ApiCharge, type ApiRuleOf, toRule } from "../pricing/rules.mapper";
import { toPaise, toRupees } from "../http/money";
import { safeWhatsAppLink } from "../enquiries/enquiries.mapper";
import type { ApiRequest } from "../http/request";
import type {
  ActivityEntity,
  ActivityEntry,
  AdminCar,
  AdminOverview,
  Areas,
  CarChanges,
  NewCarPhoto,
  EnquiryDetail,
  ImportKind,
  ImportReport,
  ImportStep,
  InsuranceBand,
  NewInsuranceBand,
  NewShowroomOffer,
  NewState,
  NewTaxRule,
  Page,
  Pincode,
  PriceCorrection,
  PriceRecord,
  QuoteCorrection,
  QuoteDecision,
  QuoteQuery,
  QuoteRecord,
  QuoteReview,
  Rto,
  RulePreview,
  RuleReplacement,
  StaffRole,
  TeamMember,
} from "./admin.types";

/**
 * API CLIENT (admin tools): prices and quotes with their history, enquiry details, cars,
 * areas, tax rules, team and activity. Rupees and percent here; paise and basis points on the
 * wire. The API checks the permission of every call.
 */

/** Basis points: 1% = 100. */
const toBps = (percent: number) => Math.round(percent * 100);

type ApiList<T, Id = number> = { data: T[]; nextAfter: Id | null };
type ApiPrice = Omit<PriceRecord, "amountRupees"> & { amountPaise: number };
type ApiQuote = Omit<QuoteRecord, "charges" | "benefits"> & {
  charges: { code: QuoteRecord["charges"][number]["code"]; amountPaise: number }[];
  benefits: (Omit<QuoteRecord["benefits"][number], "valueRupees"> & { valuePaise: number })[];
};
type ApiRule = ApiRuleOf<TaxRule>;
type ApiBand = Omit<InsuranceBand, "lowPercent" | "highPercent"> & {
  lowBps: number;
  highBps: number;
};

const fromCharge = (charge: RuleCharge): ApiCharge =>
  charge.kind === "percent"
    ? { rateBps: toBps(charge.percent) }
    : { amountPaise: toPaise(charge.rupees) };

/** A quote's own fields as the API takes them (shared by publishing, correcting, importing). */
export const toApiQuoteFields = (
  quote: Omit<NewShowroomOffer, "showroomId" | "variantId" | "ownerType" | "effectiveFrom">,
) => ({
  collectedOn: quote.collectedOn,
  source: quote.source,
  waitingDays: quote.waitingDays,
  insurance: quote.insurance,
  notes: quote.notes,
  charges: quote.charges.map((c) => ({ code: c.code, amountPaise: toPaise(c.amountRupees) })),
  benefits: quote.benefits.map((b) => ({
    kind: b.kind,
    description: b.description,
    valuePaise: toPaise(b.valueRupees),
    conditions: b.conditions,
  })),
});

const queryString = (params: Record<string, string | number | null | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") query.set(key, String(value));
  }
  return query.size > 0 ? `?${query}` : "";
};

const PRICES = "/v1/admin/ex-showroom-prices";
const QUOTES = "/v1/admin/showroom-offers";
const RULES = "/v1/admin/tax-rules";

export function createAdminToolsApi(request: ApiRequest) {
  const put = <T>(path: string, body: unknown) => request<T>(path, body, { method: "PUT" });

  return {
    getOverview: () => request<AdminOverview>("/v1/admin/overview"),

    // --- Prices ------------------------------------------------------------------------------
    async listPrices(variantId: string | null, after: number | null): Promise<Page<PriceRecord>> {
      const body = await request<ApiList<ApiPrice>>(
        `${PRICES}${queryString({ variantId, after })}`,
      );
      return {
        nextAfter: body.nextAfter,
        items: body.data.map(({ amountPaise, ...price }) => ({
          ...price,
          amountRupees: toRupees(amountPaise),
        })),
      };
    },
    correctPrice: (id: number, { amountRupees, ...correction }: PriceCorrection) =>
      request<{ id: number }>(`${PRICES}/${id}/correct`, {
        ...correction,
        amountPaise: toPaise(amountRupees),
      }),
    withdrawPrice: (id: number, reason: string) =>
      request<{ reopenedId: number | null }>(`${PRICES}/${id}/withdraw`, { reason }),

    // --- Quotes ------------------------------------------------------------------------------
    async listQuotes(
      { showroomId, toReview }: QuoteQuery,
      after: number | null,
    ): Promise<Page<QuoteRecord>> {
      const body = await request<ApiList<ApiQuote>>(
        `${QUOTES}${queryString({ showroomId, review: toReview ? "waiting" : null, after })}`,
      );
      return {
        nextAfter: body.nextAfter,
        items: body.data.map((quote) => ({
          ...quote,
          charges: quote.charges.map((c) => ({
            code: c.code,
            amountRupees: toRupees(c.amountPaise),
          })),
          benefits: quote.benefits.map(({ valuePaise, ...benefit }) => ({
            ...benefit,
            valueRupees: toRupees(valuePaise),
          })),
        })),
      };
    },
    listQuoteReviews: async (id: number) =>
      (await request<{ data: QuoteReview[] }>(`${QUOTES}/${id}/reviews`)).data,
    reviewQuote: (id: number, version: number, decision: QuoteDecision) =>
      request<{ id: number; version: number }>(`${QUOTES}/${id}/reviews`, { version, ...decision }),
    correctQuote: (id: number, { reason, ...quote }: QuoteCorrection, confirmUnusual: boolean) =>
      request<{ id: number }>(`${QUOTES}/${id}/correct`, {
        ...toApiQuoteFields(quote),
        reason,
        confirmUnusual,
      }),
    withdrawQuote: (id: number, reason: string) =>
      request<{ reopenedId: number | null }>(`${QUOTES}/${id}/withdraw`, { reason }),
    importQuotes: (quotes: NewShowroomOffer[], { save, confirmUnusual }: ImportStep) =>
      request<ImportReport>("/v1/admin/imports/showroom-offers", {
        save,
        confirmUnusual,
        offers: quotes.map((quote) => ({
          showroomId: quote.showroomId,
          variantId: quote.variantId,
          ownerType: quote.ownerType,
          effectiveFrom: quote.effectiveFrom,
          ...toApiQuoteFields(quote),
        })),
      }),

    // --- Enquiries ---------------------------------------------------------------------------
    getEnquiryDetail: (id: string) =>
      request<EnquiryDetail>(`/v1/admin/enquiries/${encodeURIComponent(id)}`),
    /** The buyer's number. The API logs who asked for it. */
    viewContact: (id: string) =>
      request<{ phone: string }>(`/v1/admin/enquiries/${encodeURIComponent(id)}/contact`, {}),
    /**
     * A WhatsApp chat with the showroom, the enquiry written out in it. The API checks again that
     * it may go there, and logs it.
     */
    writeEnquiryOnWhatsApp: async (id: string): Promise<string> => {
      const path = `/v1/admin/enquiries/${encodeURIComponent(id)}/whatsapp-message`;
      const link = safeWhatsAppLink((await request<{ link: string }>(path, {})).link);
      if (link === null) throw new Error("The API sent a link that isn’t a WhatsApp chat.");
      return link;
    },
    addEnquiryNote: (id: string, body: string) =>
      request<{ id: number }>(`/v1/admin/enquiries/${encodeURIComponent(id)}/notes`, { body }),

    /** Cars, showrooms, pincodes or prices from a file. Rows are as the API takes them. */
    importRows: (kind: ImportKind, rows: object[], step: ImportStep) =>
      request<ImportReport>(`/v1/admin/imports/${kind}`, {
        rows,
        save: step.save,
        ...(step.approvals && { approvals: step.approvals }),
      }),

    // --- Cars and areas ----------------------------------------------------------------------
    listCars: async () => (await request<{ data: AdminCar[] }>("/v1/admin/variants")).data,
    updateCar: ({ id, ...car }: CarChanges) =>
      put<CarChanges>(`/v1/admin/variants/${encodeURIComponent(id)}`, car),
    addCarPhoto: ({ carId, ...photo }: NewCarPhoto) =>
      request<CarPhoto>(`/v1/admin/variants/${encodeURIComponent(carId)}/photos`, photo),
    putCarPhotoFirst: (photoId: string) =>
      request<void>(`/v1/admin/car-photos/${photoId}/first`, undefined, { method: "PUT" }),
    removeCarPhoto: (photoId: string) =>
      request<void>(`/v1/admin/car-photos/${photoId}`, undefined, { method: "DELETE" }),
    listAreas: () => request<Areas>("/v1/admin/areas"),
    addRto: (rto: Omit<Rto, "stateCode">) => request<Rto>("/v1/admin/rtos", rto),
    updateRto: ({ code, name, district, city }: Omit<Rto, "stateCode">) =>
      put<Rto>(`/v1/admin/rtos/${encodeURIComponent(code)}`, { name, district, city }),
    addPincode: (pincode: Pincode) => request<Pincode>("/v1/admin/pincodes", pincode),
    updatePincode: ({ pincode, ...area }: Pincode) =>
      put<Pincode>(`/v1/admin/pincodes/${pincode}`, area),

    // --- Tax rules and insurance --------------------------------------------------------------
    async listRules(): Promise<{ rules: TaxRule[]; insurance: InsuranceBand[] }> {
      const body = await request<{ rules: ApiRule[]; insurance: ApiBand[] }>(RULES);
      return {
        rules: body.rules.map((rule) => toRule<TaxRule>(rule)),
        insurance: body.insurance.map(({ lowBps, highBps, ...band }) => ({
          ...band,
          lowPercent: lowBps / 100,
          highPercent: highBps / 100,
        })),
      };
    },
    async previewRule(id: number, charge: RuleCharge, effectiveFrom: string): Promise<RulePreview> {
      const body = await request<
        Omit<RulePreview, "changes"> & {
          changes: {
            variant: { id: string; displayName: string };
            beforePaise: number;
            afterPaise: number;
          }[];
        }
      >(`${RULES}/${id}/preview`, { charge: fromCharge(charge), effectiveFrom });
      return {
        ...body,
        changes: body.changes.map((change) => ({
          carId: change.variant.id,
          carName: change.variant.displayName,
          beforeRupees: toRupees(change.beforePaise),
          afterRupees: toRupees(change.afterPaise),
        })),
      };
    },
    replaceRule: (id: number, { charge, ...version }: RuleReplacement) =>
      request<{ id: number }>(`${RULES}/${id}/replace`, { ...version, charge: fromCharge(charge) }),
    addRule: ({ charge, conditions, ...rule }: NewTaxRule) => {
      const { priceMinRupees, priceMaxRupees, ...rest } = conditions;
      return request<{ id: number }>(RULES, {
        ...rule,
        charge: fromCharge(charge),
        conditions: {
          ...rest,
          priceMinPaise: toPaise(priceMinRupees),
          priceMaxPaise: priceMaxRupees === null ? null : toPaise(priceMaxRupees),
        },
      });
    },
    addState: ({ lowPercent, highPercent, ...state }: NewState) =>
      request<{ code: string }>("/v1/admin/states", {
        ...state,
        lowBps: toBps(lowPercent),
        highBps: toBps(highPercent),
      }),
    /** The rule says what the authority published. */
    reviewRule: (id: number, issuingAuthority: string) =>
      request<{ id: number }>(`${RULES}/${id}/review`, { issuingAuthority }),
    undoRule: (id: number) => request<{ reopenedId: number | null }>(`${RULES}/${id}/undo`, {}),
    replaceInsurance: ({ lowPercent, highPercent, ...band }: NewInsuranceBand) =>
      request<{ id: number }>("/v1/admin/insurance-bands", {
        ...band,
        lowBps: toBps(lowPercent),
        highBps: toBps(highPercent),
      }),
    undoInsurance: (id: number) =>
      request<{ reopenedId: number }>(`/v1/admin/insurance-bands/${id}/undo`, {}),

    // --- Team and activity --------------------------------------------------------------------
    listTeam: async () => (await request<{ data: TeamMember[] }>("/v1/admin/team")).data,
    addTeamMember: (email: string, role: StaffRole) =>
      request<TeamMember>("/v1/admin/team", { email, role }),
    changeRole: (userId: string, role: TeamMember["role"]) =>
      put<TeamMember>(`/v1/admin/team/${encodeURIComponent(userId)}`, { role }),
    async listActivity(
      entity: ActivityEntity | null,
      after: number | null,
    ): Promise<Page<ActivityEntry>> {
      const body = await request<ApiList<ActivityEntry>>(
        `/v1/admin/activity${queryString({ entity, after })}`,
      );
      return { items: body.data, nextAfter: body.nextAfter };
    },
  };
}

export type AdminToolsApi = ReturnType<typeof createAdminToolsApi>;
