import { FairQuoteApiError } from "@/services/fairquote/http/request";
import { jsonResponse } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import { input, tharResponse } from "@/services/fairquote/pricing/testing/fair-price";
import { describe, expect, it, vi } from "vitest";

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
});
