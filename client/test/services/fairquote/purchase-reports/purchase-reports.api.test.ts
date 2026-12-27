import { expect, it, vi } from "vitest";

import { createPurchaseReportsApi } from "@/services/fairquote/purchase-reports/purchase-reports.api";

it("sends a purchase in paise with its key, and reads it back in rupees", async () => {
  const stored = {
    id: "p1",
    lines: [{ code: "ex_showroom", amountPaise: 10_00_000_00 }],
    discounts: [{ kind: "cash", amountPaise: 15_000_00 }],
    paidPaise: 9_85_000_00,
    paymentMode: "loan",
  };
  const request = vi.fn().mockResolvedValue(stored);
  const report = await createPurchaseReportsApi(request).reportPurchase(
    {
      quote: { type: "private_offer", requestId: "r1" },
      showroomId: null,
      lines: [{ code: "ex_showroom", amount: 10_00_000 }],
      discounts: [{ kind: "cash", amount: 15_000 }],
      boughtOn: "2026-12-01",
      bookedOn: null,
      deliveredOn: null,
      evidenceRef: "INV-1",
    },
    "key-12345",
  );
  const [path, body, options] = request.mock.calls[0]!;
  expect(path).toBe("/v1/purchase-reports");
  expect(body).toMatchObject({ lines: stored.lines, discounts: stored.discounts, consent: true });
  expect(options).toEqual({ headers: { "idempotency-key": "key-12345" } });
  expect(report).toMatchObject({ paid: 9_85_000, payment: "loan" });
  expect(report.lines).toEqual([{ code: "ex_showroom", amount: 10_00_000 }]);
});
