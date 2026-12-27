import { recordingFetch } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import { describe, expect, it } from "vitest";

describe("publishExShowroomPrice", () => {
  it("posts rupees as paise with the session token and maps the answer back", async () => {
    let sent: { url: string; init?: RequestInit } | undefined;
    const fetchImpl = (url: string | URL | Request, init?: RequestInit) => {
      sent = { url: String(url), init };
      return Promise.resolve(
        new Response(
          JSON.stringify({
            id: 9,
            variantId: "thar-lx-4wd-at",
            stateCode: "TG",
            amountPaise: 18_49_000_00,
            validFrom: "2027-01-01",
            supersededId: 4,
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      );
    };
    const api = createLiveApi("https://api.test", fetchImpl, () => Promise.resolve("admin-token"));

    const published = await api.publishExShowroomPrice({
      variantId: "thar-lx-4wd-at",
      stateCode: "TG",
      amountRupees: 18_49_000,
      effectiveFrom: "2027-01-01",
      source: "Price list",
      sourceUrl: null,
    });

    expect(sent?.url).toBe("https://api.test/v1/admin/ex-showroom-prices");
    expect((sent?.init?.headers as Record<string, string>).authorization).toBe(
      "Bearer admin-token",
    );
    expect(JSON.parse(String(sent?.init?.body))).toMatchObject({ amountPaise: 18_49_000_00 });
    expect(published).toEqual({
      id: 9,
      variantId: "thar-lx-4wd-at",
      stateCode: "TG",
      amountRupees: 18_49_000,
      validFrom: "2027-01-01",
      supersededId: 4,
    });
  });
});

it("posts a showroom offer in paise", async () => {
  const { calls, fetchImpl } = recordingFetch({ id: 7, supersededId: null }, 201);
  const api = createLiveApi("https://api.test", fetchImpl, () => Promise.resolve("admin-token"));
  await api.publishShowroomOffer({
    showroomId: "metro-motors",
    variantId: "thar-lx-4wd-at",
    ownerType: "company",
    effectiveFrom: "2026-12-21",
    collectedOn: "2026-12-20",
    source: "dealer_quote",
    waitingDays: 30,
    insurance: null,
    notes: null,
    charges: [{ code: "ex_showroom", amountRupees: 15_25_000 }],
    benefits: [
      { kind: "cash_discount", description: "Year end", valueRupees: 20_000, conditions: null },
    ],
  });
  expect(calls[0]?.url).toBe("https://api.test/v1/admin/showroom-offers");
  expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject({
    ownerType: "company",
    charges: [{ code: "ex_showroom", amountPaise: 15_25_000_00 }],
    benefits: [{ kind: "cash_discount", valuePaise: 20_000_00 }],
  });
});

it("reviews a quote by version, and lists what waits for one", async () => {
  const { calls, fetchImpl } = recordingFetch({ data: [], nextAfter: null, id: 7, version: 4 });
  const api = createLiveApi("https://api.test", fetchImpl);
  await api.reviewQuote(7, 3, { decision: "rejected", evidenceRef: null, reason: "Wrong car" });
  await api.listQuotes({ showroomId: null, toReview: true }, null);
  expect(calls[0]?.url).toBe("https://api.test/v1/admin/showroom-offers/7/reviews");
  expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
    version: 3,
    decision: "rejected",
    evidenceRef: null,
    reason: "Wrong car",
  });
  expect(calls[1]?.url).toBe("https://api.test/v1/admin/showroom-offers?review=waiting");
});

it("sends the approvals of a file only where the API takes them", async () => {
  const { calls, fetchImpl } = recordingFetch({ saved: true, rows: [] });
  const api = createLiveApi("https://api.test", fetchImpl);
  const step = { save: true, confirmUnusual: true };
  await api.importRows("ex-showroom-prices", [{}], { ...step, approvals: ["a", null] });
  await api.importRows("cars", [{}], step);
  const bodies = calls.map((call) => JSON.parse(String(call.init?.body)) as object);
  expect(bodies).toEqual([
    { rows: [{}], save: true, approvals: ["a", null] },
    { rows: [{}], save: true },
  ]);
});
