import { jsonResponse, recordingFetch } from "@/services/fairquote/http/testing/fetch";
import { createLiveApi } from "@/services/fairquote/live-api";
import { tharResponse } from "@/services/fairquote/pricing/testing/fair-price";
import { describe, expect, it, vi } from "vitest";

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

it("edits a showroom with PUT", async () => {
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
});
