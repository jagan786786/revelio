import { recordingFetch } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import { expect, it } from "vitest";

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
