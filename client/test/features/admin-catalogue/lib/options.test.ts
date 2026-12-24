import { describe, expect, it } from "vitest";
import { fuelOptions, labelOf, transmissionOptions } from "@/features/admin-catalogue/lib/options";
import { FUELS, TRANSMISSIONS } from "@/services/fairquote";

describe("fuelOptions", () => {
  it("offers every fuel the API accepts", () => {
    expect(fuelOptions.map((option) => option.value)).toEqual([...FUELS]);
  });

  it("writes CNG in capitals and the rest with one", () => {
    expect(Object.fromEntries(fuelOptions.map((o) => [o.value, o.label]))).toMatchObject({
      petrol: "Petrol",
      diesel: "Diesel",
      cng: "CNG",
      electric: "Electric",
    });
  });
});

describe("transmissionOptions", () => {
  it("offers both gearboxes, named for a buyer", () => {
    expect(transmissionOptions).toEqual([
      { value: "manual", label: "Manual" },
      { value: "automatic", label: "Automatic" },
    ]);
    expect(transmissionOptions.map((option) => option.value)).toEqual([...TRANSMISSIONS]);
  });
});

describe("labelOf", () => {
  it("finds the label for a value", () => {
    expect(labelOf(fuelOptions, "cng")).toBe("CNG");
  });

  it("shows a value it does not know rather than nothing", () => {
    expect(labelOf(fuelOptions, "hydrogen")).toBe("hydrogen");
  });

  it("shows nothing for no value", () => {
    expect(labelOf(fuelOptions, "")).toBe("");
  });
});
