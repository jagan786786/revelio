import { toPaise, toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import type { FairPriceInput } from "../pricing/pricing.types";
import type {
  NewPriceReport,
  PriceReport,
  MyReportsPage,
  ReportAnswer,
  ReportStatus,
  StaffReport,
  StaffReportsPage,
} from "./price-reports.types";

export type ApiPriceReport = {
  id: string;
  reference: string;
  variantId: string;
  variantName: string;
  pincode: string;
  ownerType: FairPriceInput["ownerType"];
  paymentMode: FairPriceInput["payment"];
  showroomName: string | null;
  chargeCode: string;
  shownPaise: number;
  expectedPaise: number | null;
  message: string | null;
  status: ReportStatus;
  answer: string | null;
  replacementOfferId: number | null;
  createdAt: string;
};

const toPriceReport = (api: ApiPriceReport): PriceReport => ({
  id: api.id,
  reference: api.reference,
  variantId: api.variantId,
  variantName: api.variantName,
  pincode: api.pincode,
  ownerType: api.ownerType,
  payment: api.paymentMode,
  showroomName: api.showroomName,
  code: api.chargeCode,
  shown: toRupees(api.shownPaise),
  expected: api.expectedPaise === null ? null : toRupees(api.expectedPaise),
  message: api.message,
  status: api.status,
  answer: api.answer,
  replacementOfferId: api.replacementOfferId,
  createdAt: api.createdAt,
});
const toStaffReport = (api: ApiPriceReport & { version: number }): StaffReport => ({
  ...toPriceReport(api),
  version: api.version,
});

export function createPriceReportsApi(request: ApiRequest) {
  return {
    async reportPrice(report: NewPriceReport, key: string): Promise<PriceReport> {
      const { purchase, offerId, savedQuote, code, shown, expected, message } = report;
      const body = {
        variantId: purchase.variantId,
        pincode: purchase.pincode,
        ownerType: purchase.ownerType,
        paymentMode: purchase.payment,
        offerId: offerId ?? null,
        savedQuote: savedQuote ?? null,
        chargeCode: code,
        shownPaise: toPaise(shown),
        expectedPaise: expected === null ? null : toPaise(expected),
        message,
      };
      const headers = { "idempotency-key": key };
      return toPriceReport(await request<ApiPriceReport>("/v1/price-reports", body, { headers }));
    },

    async listMyReports(after: string | null): Promise<MyReportsPage> {
      const query = after ? `?after=${encodeURIComponent(after)}` : "";
      const body = await request<{ data: ApiPriceReport[]; nextAfter: string | null }>(
        `/v1/price-reports${query}`,
      );
      return { reports: body.data.map(toPriceReport), nextAfter: body.nextAfter };
    },

    /** price-reports:manage */
    async listReports(
      status: ReportStatus | null,
      after: string | null,
    ): Promise<StaffReportsPage> {
      const query = new URLSearchParams();
      if (status) query.set("status", status);
      if (after) query.set("after", after);
      const body = await request<{
        data: (ApiPriceReport & { version: number })[];
        nextAfter: string | null;
      }>(`/v1/admin/price-reports${query.size > 0 ? `?${query}` : ""}`);
      return { reports: body.data.map(toStaffReport), nextAfter: body.nextAfter };
    },

    answerReport(id: string, answer: ReportAnswer): Promise<void> {
      const path = `/v1/admin/price-reports/${encodeURIComponent(id)}`;
      return request<void>(path, answer, { method: "PATCH" });
    },
  };
}
