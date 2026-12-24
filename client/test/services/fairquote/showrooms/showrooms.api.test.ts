import { recordingFetch } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import { input } from "@/services/fairquote/pricing/testing/fair-price";
import { expect, it } from "vitest";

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
