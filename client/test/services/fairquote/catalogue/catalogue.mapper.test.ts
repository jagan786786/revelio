import { describe, expect, it } from "vitest";
import { toVariant, type ApiVariant } from "@/services/fairquote/catalogue/catalogue.mapper";

const api: ApiVariant = {
  id: "thar-lx-4wd-at",
  brand: "Mahindra",
  model: "Thar",
  name: "LX 4WD AT",
  displayName: "Mahindra Thar LX 4WD AT",
};

describe("toVariant", () => {
  it("reads the API's variant as the app's car", () => {
    expect(toVariant(api, 15_25_000)).toEqual({
      id: "thar-lx-4wd-at",
      brand: "Mahindra",
      model: "Thar",
      variant: "LX 4WD AT",
      name: "Mahindra Thar LX 4WD AT",
      exShowroom: 15_25_000,
    });
  });

  it("shows no price until one is known, rather than a wrong one", () => {
    expect(toVariant(api).exShowroom).toBe(0);
  });

  it("keeps the API's own display name, so the list reads as the API sorted it", () => {
    expect(toVariant(api).name).toBe(api.displayName);
    expect(toVariant(api).variant).toBe(api.name);
  });
});
