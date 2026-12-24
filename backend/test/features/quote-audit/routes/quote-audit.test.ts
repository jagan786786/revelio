import { describe, expect, it } from "vitest";
import { useHttpApp } from "../../../../src/testing/http-app.js";

const { start, context } = useHttpApp();

describe("POST /v1/quote-audits", () => {
  const quote = {
    variantId: "thar-lx-4wd-at",
    pincode: "500084",
    asOf: "2026-12-11",
    lines: [
      { code: "road_tax", amountPaise: 999_999_00 },
      { code: "insurance", amountPaise: 1_00 },
      { code: "accessories", amountPaise: 25_000_00 },
    ],
  };

  it("audits each line against the fair price", async () => {
    await start();
    const fair = await context().app.inject({
      url: "/v1/fair-price?variantId=thar-lx-4wd-at&pincode=500084&asOf=2026-12-11",
    });
    const roadTax =
      fair
        .json<{ fixed: { lines: { component: string; amountPaise: number }[] } }>()
        .fixed.lines.find((line) => line.component === "road_tax")?.amountPaise ?? -1;

    const response = await context().app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      payload: quote,
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const body = response.json<{
      lines: { code: string; verdict: string; fairAmountPaise: number; overchargePaise: number }[];
      totals: { overchargePaise: number };
      fairPrice: object;
    }>();
    // The very fair price the lines were checked against, whole: a screen never mixes two.
    expect(body.fairPrice).toEqual(fair.json());
    expect(body.lines.map((line) => [line.code, line.verdict])).toEqual([
      ["road_tax", "overcharged"],
      ["insurance", "fair"],
      ["accessories", "refusable"],
    ]);
    expect(body.lines[0]?.fairAmountPaise).toBe(roadTax);
    expect(body.totals.overchargePaise).toBe(999_999_00 - roadTax + 25_000_00);
  });

  it("rejects a repeated line code", async () => {
    await start();
    const response = await context().app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      payload: { ...quote, lines: [quote.lines[0], quote.lines[0]] },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json<{ code: string }>().code).toBe("invalid_request");
  });

  it("answers 404 for a car we can't price", async () => {
    await start();
    const response = await context().app.inject({
      method: "POST",
      url: "/v1/quote-audits",
      payload: { ...quote, variantId: "no-such-car" },
    });
    expect(response.statusCode).toBe(404);
  });
});
