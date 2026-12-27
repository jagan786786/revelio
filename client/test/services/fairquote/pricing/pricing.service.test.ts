import { expect, it, vi } from "vitest";
import { getFairPrice } from "@/services/fairquote/pricing/pricing.service";

vi.mock("@/services/fairquote/session", () => ({ liveApi: {} }));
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
