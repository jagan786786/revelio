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
    effectiveFrom: "2026-12-21",
    collectedOn: "2026-12-20",
    source: "dealer_quote",
    waitingDays: 30,
    notes: null,
    charges: [{ code: "ex_showroom", amountRupees: 15_25_000 }],
    benefits: [
      { kind: "cash_discount", description: "Year end", valueRupees: 20_000, conditions: null },
    ],
  });
  expect(calls[0]?.url).toBe("https://api.test/v1/admin/showroom-offers");
  expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject({
    charges: [{ code: "ex_showroom", amountPaise: 15_25_000_00 }],
    benefits: [{ kind: "cash_discount", valuePaise: 20_000_00 }],
  });
});
