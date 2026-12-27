import { describe, expect, it } from "vitest";

import { fromQuoteRequest, type StartingPoint } from "@/features/purchase-reports/lib/from-quote";
import {
  purchaseSchema,
  startingValues,
  toReport,
  type PurchaseValues,
} from "@/features/purchase-reports/lib/schema";
import type { QuoteRequest } from "@/services/fairquote";

const start: StartingPoint = {
  quote: { type: "saved_quote", quoteId: "q1", version: 2 },
  variantId: "thar",
  variantName: "Thar",
  showroomName: null,
  charges: [{ code: "ex_showroom", amount: 10_00_000 }],
  discounts: { cash: 15_000 },
};
const filled: PurchaseValues = {
  ...startingValues(start),
  showroomId: "s1",
  boughtOn: "2026-12-01",
  evidenceRef: "INV-1",
  consent: true,
};
const problems = (change: Partial<PurchaseValues>) =>
  purchaseSchema.safeParse({ ...filled, ...change }).error?.issues.map((i) => i.path.join("."));

describe("what a buyer paid", () => {
  it("starts from the quote, but never with their consent, date or paper filled in", () => {
    const result = purchaseSchema.safeParse(startingValues(start));
    expect(result.error?.issues.map((issue) => issue.path[0]).sort()).toEqual([
      "boughtOn",
      "consent",
      "evidenceRef",
      "showroomId",
    ]);
  });

  it("goes out without what was left empty", () => {
    const report = toReport(start, purchaseSchema.parse(filled));
    expect(report).toMatchObject({
      showroomId: "s1",
      discounts: [{ kind: "cash", amount: 15_000 }],
      bookedOn: null,
    });
  });

  it("refuses dates and discounts that can't be", () => {
    expect(problems({ boughtOn: "2999-01-01" })).toEqual(["boughtOn"]);
    expect(problems({ bookedOn: "2026-11-10", deliveredOn: "2026-11-09" })).toEqual([
      "deliveredOn",
    ]);
    expect(problems({ cash: "1000000" })).toEqual(["cash"]);
  });
});

it("starts a private offer from the version they chose, and from nothing when they chose none", () => {
  const version = (n: number, amount: number) => ({
    version: n,
    charges: [{ code: "ex_showroom", amount }],
    benefits: [
      { kind: "exchange_bonus", value: 30_000 },
      { kind: "free_service", value: 5_000 },
    ],
  });
  const request = {
    id: "r1",
    variantId: "thar",
    variantName: "Thar",
    chosen: { responseId: "b1", version: 1 },
    branches: [{ id: "b1", showroomName: "Deccan", versions: [version(2, 9), version(1, 10)] }],
  } as unknown as QuoteRequest;
  expect(fromQuoteRequest(request)).toMatchObject({
    showroomName: "Deccan",
    charges: [{ code: "ex_showroom", amount: 10 }],
    discounts: { exchange: 30_000 },
  });
  expect(fromQuoteRequest({ ...request, chosen: null })).toBeNull();
});
