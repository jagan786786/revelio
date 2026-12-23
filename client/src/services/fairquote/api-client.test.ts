import { describe, expect, it, vi } from "vitest";

import { createLiveApi, FairQuoteApiError, toFairPrice, type ApiFairPrice } from "./api-client";

/** A trimmed response from `GET /v1/fair-price` for the Thar at 500084 on a loan. */
const tharResponse: ApiFairPrice = {
  variant: {
    id: "thar-lx-4wd-at",
    brand: "Mahindra",
    model: "Thar",
    name: "LX 4WD AT",
    displayName: "Mahindra Thar LX 4WD AT",
  },
  location: { pincode: "500084", locality: "Kondapur", rtoCode: "TG-07", rtoName: "Kondapur" },
  asOf: "2026-12-12",
  ownerType: "individual",
  paymentMode: "loan",
  fixed: {
    lines: [
      {
        component: "ex_showroom",
        label: "Ex-showroom price",
        amountPaise: 1_525_000_00,
        basis: "Manufacturer price",
        source: "Mahindra price list",
      },
      {
        component: "road_tax",
        label: "Road tax",
        amountPaise: 274_500_00,
        basis: "18% of ex-showroom",
        source: "Telangana MV Taxation Act",
      },
      {
        component: "road_safety_cess",
        label: "Road safety cess",
        amountPaise: 5_000_00,
        basis: "Fixed",
        source: "TG MV Taxation (Amendment) Act 2026",
      },
    ],
    totalPaise: 1_789_250_00,
  },
  insurance: { lowPaise: 37_973_00, highPaise: 44_073_00, source: "Market estimate" },
  onRoad: { lowPaise: 1_827_223_00, highPaise: 1_833_323_00 },
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": status < 400 ? "application/json" : "application/problem+json" },
  });
}

const input = {
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  ownerType: "individual",
  payment: "loan",
} as const;

describe("createLiveApi().getFairPrice", () => {
  it("asks the API with its own parameter names", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(tharResponse));
    await createLiveApi("https://api.test", fetchMock).getFairPrice(input);

    const url = new URL(fetchMock.mock.calls[0]?.[0] as string);
    expect(url.pathname).toBe("/v1/fair-price");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      variantId: "thar-lx-4wd-at",
      pincode: "500084",
      ownerType: "individual",
      paymentMode: "loan",
    });
  });

  it("converts paise to rupees and keeps every fixed line", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(tharResponse));
    const price = await createLiveApi("https://api.test", fetchMock).getFairPrice(input);

    expect(price.variant.name).toBe("Mahindra Thar LX 4WD AT");
    expect(price.variant.exShowroom).toBe(1_525_000);
    expect(price.fixedTotal).toBe(1_789_250);
    expect(price.fairLow).toBe(1_827_223);
    expect(price.fairHigh).toBe(1_833_323);
    expect(price.lines.filter((line) => line.bucket === "fixed").map((line) => line.id)).toEqual([
      "ex_showroom",
      "road_tax",
      "road_safety_cess",
    ]);
    expect(price.sourceNote).toContain("Kondapur, TG-07");
  });

  it("prices dealer add-ons at a fair ₹0", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(tharResponse));
    const price = await createLiveApi("https://api.test", fetchMock).getFairPrice(input);
    const optional = price.lines.filter((line) => line.bucket === "optional");

    expect(optional.length).toBeGreaterThan(0);
    expect(optional.every((line) => line.fairAmount === 0)).toBe(true);
  });

  it("shows the API's own message for a request it can't price", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(
          { status: 422, code: "pincode_not_served", detail: "We don't cover 110001 yet." },
          422,
        ),
      );
    const call = createLiveApi("https://api.test", fetchMock).getFairPrice(input);

    await expect(call).rejects.toBeInstanceOf(FairQuoteApiError);
    await expect(call).rejects.toMatchObject({
      message: "We don't cover 110001 yet.",
      status: 422,
      code: "pincode_not_served",
    });
  });

  it("hides server error details behind a generic message", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ status: 500, detail: "pg: connection refused" }, 500));

    await expect(
      createLiveApi("https://api.test", fetchMock).getFairPrice(input),
    ).rejects.toMatchObject({ message: "Something went wrong on our side. Please try again." });
  });

  it("explains a network failure", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(
      createLiveApi("https://api.test", fetchMock).getFairPrice(input),
    ).rejects.toMatchObject({ status: 0, message: expect.stringContaining("couldn’t reach") });
  });
});

describe("session tokens", () => {
  it("sends the signed-in buyer's token as a bearer header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(tharResponse));
    await createLiveApi("https://api.test", fetchMock, () =>
      Promise.resolve("tok_123"),
    ).getFairPrice(input);

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).toMatchObject({ authorization: "Bearer tok_123" });
  });

  it("sends no authorization header when signed out", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(tharResponse));
    await createLiveApi("https://api.test", fetchMock, () => Promise.resolve(null)).getFairPrice(
      input,
    );

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.headers).not.toHaveProperty("authorization");
  });

  it("asks the API who the caller is", async () => {
    const me = { userId: "user_1", role: "user", sessionId: "sess_1" };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(me));
    const api = createLiveApi("https://api.test", fetchMock, () => Promise.resolve("tok_123"));

    await expect(api.getMe()).resolves.toEqual(me);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.test/v1/me");
  });

  it("shows the API's message when it rejects the session", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          status: 401,
          code: "unauthenticated",
          detail: "Your session is invalid or has expired.",
        },
        401,
      ),
    );
    const api = createLiveApi("https://api.test", fetchMock, () => Promise.resolve("old"));

    await expect(api.getMe()).rejects.toMatchObject({
      status: 401,
      message: "Your session is invalid or has expired.",
    });
  });
});

describe("createLiveApi().listVariants", () => {
  it("returns the catalogue with display names", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ data: [tharResponse.variant] }));
    const variants = await createLiveApi("https://api.test", fetchMock).listVariants();

    expect(variants).toEqual([
      {
        id: "thar-lx-4wd-at",
        brand: "Mahindra",
        model: "Thar",
        variant: "LX 4WD AT",
        name: "Mahindra Thar LX 4WD AT",
        exShowroom: 0,
      },
    ]);
  });
});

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

/** A fetch that records each call and answers with `body`. */
function recordingFetch(body: unknown, status = 200) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" },
      }),
    );
  };
  return { calls, fetchImpl };
}

const headersOf = (init?: RequestInit) => init?.headers as Record<string, string>;

describe("showrooms and enquiries", () => {
  it("asks for showrooms near the buyer's pincode, best value first", async () => {
    const { calls, fetchImpl } = recordingFetch({
      variantId: "thar-lx-4wd-at",
      asOf: "2026-12-21",
      radiusKm: 15,
      total: 0,
      showrooms: [],
    });
    const api = createLiveApi("https://api.test", fetchImpl);
    const variant = {
      id: "thar-lx-4wd-at",
      brand: "Mahindra",
      model: "Thar",
      variant: "LX",
      name: "Mahindra Thar LX",
      exShowroom: 0,
    };
    const comparison = await api.compareShowrooms(
      { ...input, ownerType: "company", radiusKm: 15 },
      variant,
    );
    expect(calls[0]?.url).toBe(
      "https://api.test/v1/showrooms?variantId=thar-lx-4wd-at&pincode=500084&ownerType=company&paymentMode=loan&radiusKm=15&sort=price",
    );
    expect(comparison).toMatchObject({ variant, radiusKm: 15, showrooms: [] });
  });

  it("sends an enquiry with its Idempotency-Key and the buyer's token", async () => {
    const { calls, fetchImpl } = recordingFetch(
      {
        enquiry: { id: "ab12cd34-0000-4000-8000-000000000000" },
        showroom: { name: "Metro Motors" },
        contactLinks: { call: "tel:+914012345678", whatsapp: null, email: null },
      },
      201,
    );
    const api = createLiveApi("https://api.test", fetchImpl, () => Promise.resolve("user-token"));
    const receipt = await api.sendEnquiry(
      {
        showroomId: "metro-motors",
        variantId: "thar-lx-4wd-at",
        offerId: 42,
        buyerName: "Sai",
        phone: "9849012345",
        preferredContact: "call",
        message: null,
      },
      "click-0001-abcd",
    );
    expect(calls[0]?.init?.method).toBe("POST");
    expect(headersOf(calls[0]?.init)).toMatchObject({
      "idempotency-key": "click-0001-abcd",
      authorization: "Bearer user-token",
      "content-type": "application/json",
    });
    expect(receipt).toMatchObject({ reference: "AB12CD34", showroomName: "Metro Motors" });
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
});

describe("admin, history, notifications and data rights", () => {
  it("edits a showroom with PUT and moves an enquiry with PATCH", async () => {
    const { calls, fetchImpl } = recordingFetch({ id: "metro-motors", isActive: false });
    const api = createLiveApi("https://api.test", fetchImpl, () => Promise.resolve("admin-token"));
    await api.updateShowroom(
      "metro-motors",
      {
        brand: "Mahindra",
        name: "Metro Motors",
        address: "Plot 12",
        area: "Miyapur",
        pincode: "500049",
        phone: "+914023456789",
        whatsapp: null,
        email: null,
        website: null,
        openingHours: null,
        latitude: null,
        longitude: null,
        isActive: false,
      },
      3,
    );
    expect(calls[0]).toMatchObject({
      url: "https://api.test/v1/admin/showrooms/metro-motors",
      init: { method: "PUT" },
    });
    expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject({ version: 3 });

    const patch = recordingFetch({
      id: "e1",
      showroomId: "s",
      showroomName: "Metro Motors",
      variantId: "v",
      variantName: "Thar",
      preferredContact: "call",
      message: null,
      status: "sent",
      createdAt: "2026-12-22T10:00:00Z",
      buyerName: "Sai",
      phone: "+919849012345",
      consentedAt: "2026-12-22T10:00:00Z",
      statusChangedAt: "2026-12-22T11:00:00Z",
    });
    const admin = createLiveApi("https://api.test", patch.fetchImpl);
    const moved = await admin.setEnquiryStatus("e1", "sent");
    expect(patch.calls[0]?.init?.method).toBe("PATCH");
    expect(JSON.parse(String(patch.calls[0]?.init?.body))).toEqual({
      status: "sent",
      reason: null,
    });
    expect(moved).toMatchObject({ status: "sent", buyerName: "Sai" });
  });

  it("saves a price check in paise with PUT and reads it back in rupees", async () => {
    const { calls, fetchImpl } = recordingFetch({
      variantId: "thar-lx-4wd-at",
      variantName: "Mahindra Thar LX",
      pincode: "500084",
      ownerType: "individual",
      payment: "loan",
      fairLowPaise: 18_20_000_00,
      fairHighPaise: 18_60_000_00,
      checkedAt: "2026-12-22T10:00:00Z",
    });
    const api = createLiveApi("https://api.test", fetchImpl);
    const saved = await api.savePriceCheck({
      id: "x",
      variantId: "thar-lx-4wd-at",
      variantName: "Mahindra Thar LX",
      pincode: "500084",
      ownerType: "individual",
      payment: "loan",
      fairLow: 18_20_000,
      fairHigh: 18_60_000,
      checkedAt: "2026-12-22T10:00:00Z",
    });
    expect(calls[0]?.init?.method).toBe("PUT");
    expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject({ fairLowPaise: 18_20_000_00 });
    expect(saved).toMatchObject({
      id: "thar-lx-4wd-at|500084|individual|loan",
      fairLow: 18_20_000,
    });
  });

  it("handles 204 No Content (clearing history, erasing data)", async () => {
    const calls: RequestInit[] = [];
    const fetchImpl = (_url: string | URL | Request, init?: RequestInit) => {
      calls.push(init ?? {});
      return Promise.resolve(new Response(null, { status: 204 }));
    };
    const api = createLiveApi("https://api.test", fetchImpl);
    await expect(api.clearPriceChecks()).resolves.toBeUndefined();
    expect(calls[0]?.method).toBe("DELETE");
    await api.closeMyAccount();
    expect(calls[1]?.method).toBe("DELETE");
  });

  it("marks all notifications read when no ids are given", async () => {
    const { calls, fetchImpl } = recordingFetch({ updated: 2 });
    const api = createLiveApi("https://api.test", fetchImpl);
    await api.markNotificationsRead();
    expect(calls[0]?.url).toBe("https://api.test/v1/notifications/read");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({});
  });
});
