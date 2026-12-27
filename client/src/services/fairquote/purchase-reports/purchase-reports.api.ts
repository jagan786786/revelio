import type { Page } from "../admin/admin.types";
import { toPaise, toRupees } from "../http/money";
import type { ApiRequest } from "../http/request";
import type {
  NewPurchaseReport,
  PurchaseDecision,
  PurchaseReport,
  PurchaseReportsPage,
  PurchaseReportStatus,
  ReviewedPurchase,
  ShowroomChoice,
} from "./purchase-reports.types";

type Paise<T extends { amount: number }> = Omit<T, "amount"> & { amountPaise: number };
export type ApiPurchaseReport = Omit<PurchaseReport, "lines" | "discounts" | "paid" | "payment"> & {
  lines: Paise<PurchaseReport["lines"][number]>[];
  discounts: Paise<PurchaseReport["discounts"][number]>[];
  paidPaise: number;
  paymentMode: PurchaseReport["payment"];
};
type ApiReviewed = ApiPurchaseReport &
  Pick<ReviewedPurchase, "version" | "evidenceRef" | "quotedBy">;

const toReport = <T extends ApiPurchaseReport>({
  lines,
  discounts,
  paidPaise,
  paymentMode,
  ...report
}: T) => ({
  ...report,
  payment: paymentMode,
  paid: toRupees(paidPaise),
  lines: lines.map(({ code, amountPaise }) => ({ code, amount: toRupees(amountPaise) })),
  discounts: discounts.map(({ kind, amountPaise }) => ({ kind, amount: toRupees(amountPaise) })),
});

export function createPurchaseReportsApi(request: ApiRequest) {
  return {
    async reportPurchase(report: NewPurchaseReport, key: string): Promise<PurchaseReport> {
      const body = {
        ...report,
        lines: report.lines.map(({ code, amount }) => ({ code, amountPaise: toPaise(amount) })),
        discounts: report.discounts.map(({ kind, amount }) => ({
          kind,
          amountPaise: toPaise(amount),
        })),
        consent: true,
      };
      const headers = { "idempotency-key": key };
      return toReport(await request<ApiPurchaseReport>("/v1/purchase-reports", body, { headers }));
    },

    async listMyPurchases(after: string | null): Promise<PurchaseReportsPage> {
      const query = after ? `?after=${encodeURIComponent(after)}` : "";
      const body = await request<{ data: ApiPurchaseReport[]; nextAfter: string | null }>(
        `/v1/purchase-reports${query}`,
      );
      return { reports: body.data.map(toReport), nextAfter: body.nextAfter };
    },

    withdrawPurchase: (id: string): Promise<void> =>
      request<void>(`/v1/purchase-reports/${encodeURIComponent(id)}/withdraw`, {}),

    listPurchaseShowrooms: async (variantId: string): Promise<ShowroomChoice[]> =>
      (
        await request<{ data: ShowroomChoice[] }>(
          `/v1/purchase-reports/showrooms?variantId=${encodeURIComponent(variantId)}`,
        )
      ).data,

    /** purchase-reports:review */
    async listPurchases(
      status: PurchaseReportStatus | null,
      after: string | null,
    ): Promise<Page<ReviewedPurchase, string>> {
      const query = new URLSearchParams();
      if (status) query.set("status", status);
      if (after) query.set("after", after);
      const body = await request<{ data: ApiReviewed[]; nextAfter: string | null }>(
        `/v1/admin/purchase-reports${query.size > 0 ? `?${query}` : ""}`,
      );
      return { items: body.data.map(toReport), nextAfter: body.nextAfter };
    },

    decidePurchase: (id: string, decision: PurchaseDecision): Promise<void> =>
      request<void>(`/v1/admin/purchase-reports/${encodeURIComponent(id)}/decision`, decision),
  };
}
