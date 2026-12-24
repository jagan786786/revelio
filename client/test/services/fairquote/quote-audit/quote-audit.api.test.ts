import { jsonResponse } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import type { ApiFairPrice } from "@/services/fairquote/pricing/pricing.api";
import { toFairPrice } from "@/services/fairquote/pricing/pricing.mapper";
import { input, tharResponse } from "@/services/fairquote/pricing/testing/fair-price";
import { describe, expect, it } from "vitest";

describe("auditQuote", () => {
  /** The API's fair price, with road tax and insurance as given. */
  const priced = (roadTaxPaise: number, asOf: string): ApiFairPrice => ({
    ...tharResponse,
    asOf,
    fixed: {
      ...tharResponse.fixed,
      lines: tharResponse.fixed.lines.map((line) =>
        line.component === "road_tax" ? { ...line, amountPaise: roadTaxPaise } : line,
      ),
    },
  });

  it("shows the server's audit whole, even if prices changed since the page loaded", async () => {
    const before = toFairPrice(priced(2_74_500_00, "2026-12-31"), "500084");
    const quote = {
      fair: before,
      lines: before.lines.map((line) =>
        line.id === "road_tax" ? { ...line, dealerAmount: 3_00_000 } : line,
      ),
    };
    const after = {
      ...priced(2_80_000_00, "2027-01-01"),
      onRoad: { lowPaise: 1_00, highPaise: 2_00 },
    };
    const requests: { url: string; init: RequestInit | undefined }[] = [];
    const api = createLiveApi(
      "https://api.test",
      (url, init) => {
        requests.push({ url: String(url), init });
        const lines = [{ code: "road_tax", overchargePaise: 20_000_00 }];
        return Promise.resolve(jsonResponse({ lines, fairPrice: after }));
      },
      () => Promise.resolve("token"),
    );

    const audited = await api.auditQuote(quote);

    const [request] = requests;
    expect(request?.url).toBe("https://api.test/v1/quote-audits");
    expect((request?.init?.headers as Record<string, string>).authorization).toBe("Bearer token");
    const body = JSON.parse(String(request?.init?.body)) as { lines: object[] };
    expect(body.lines).toContainEqual({ code: "road_tax", amountPaise: 3_00_000_00 });

    // The range, the date and every line are the new price's; only the amounts are the dealer's.
    expect(audited.fair).toMatchObject({ fairLow: 1, fairHigh: 2 });
    expect(audited.fair.sourceNote).toContain("2027-01-01");
    expect(audited.lines.find((line) => line.id === "road_tax")).toMatchObject({
      dealerAmount: 3_00_000,
      fairAmount: 2_80_000,
      overcharge: 20_000,
    });
  });

  it("keeps a charge the dealer quoted that the new price no longer has", async () => {
    const before = toFairPrice(tharResponse, "500084");
    const after = {
      ...tharResponse,
      fixed: {
        ...tharResponse.fixed,
        lines: tharResponse.fixed.lines.filter((line) => line.component !== "road_safety_cess"),
      },
    };
    const lines = [{ code: "road_safety_cess", overchargePaise: 5_000_00 }];
    const api = createLiveApi("https://api.test", () =>
      Promise.resolve(jsonResponse({ lines, fairPrice: after })),
    );
    const audited = await api.auditQuote({ fair: before, lines: before.lines });
    expect(audited.lines.find((line) => line.id === "road_safety_cess")).toMatchObject({
      dealerAmount: 5_000,
      fairAmount: 0,
      overcharge: 5_000,
    });
  });
});

it("uses the same amounts and labels for the calculator and an audited quote", async () => {
  const api = createLiveApi(
    "https://api.test",
    vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(tharResponse))
      .mockResolvedValueOnce(jsonResponse({ fairPrice: tharResponse, lines: [] })),
  );
  const fair = await api.getFairPrice(input);
  const audited = await api.auditQuote({ fair, lines: fair.lines });
  expect(audited.fair).toEqual(fair);
  expect(audited.fair.fixedTotal).toBe(Math.round(tharResponse.fixed.totalPaise / 100));
});
