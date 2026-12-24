import { expect, it, vi } from "vitest";
import { getFairPrice } from "@/services/fairquote/pricing/pricing.service";
import { input } from "@/services/fairquote/pricing/testing/fair-price";

vi.mock("@/services/fairquote/session", () => ({ liveApi: null }));
it("rejects an invalid pincode", async () => {
  await expect(
    getFairPrice({
      variantId: "thar-lx-4wd-at",
      pincode: "123",
      ownerType: "individual",
      payment: "loan",
    }),
  ).rejects.toThrow(/pincode/);
});

it("uses the demo calculation when the API is disconnected", async () => {
  expect(await getFairPrice(input)).toMatchObject({
    fixedTotal: 1_823_150,
    fairLow: 1_876_525,
    fairHigh: 1_907_025,
  });
});
