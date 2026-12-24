import { describe, expect, it } from "vitest";
import { boughtAs, ownerTypeLabel, quotedFor } from "@/lib/owner-type";
import { OWNER_TYPES } from "@/services/fairquote";

describe("owner type labels", () => {
  it("names each kind of buyer in the order people pick from", () => {
    expect(Object.keys(ownerTypeLabel)).toEqual([...OWNER_TYPES]);
  });

  it("uses short words on a button or a chip", () => {
    expect(ownerTypeLabel).toEqual({
      individual: "First car",
      individual_additional: "Second car",
      company: "Company",
    });
  });

  it("reads as a sentence when a screen explains the price", () => {
    expect(`Priced ${boughtAs.individual_additional}`).toBe("Priced as a second or later car");
    expect(`Priced ${boughtAs.company}`).toBe("Priced by a company");
    expect(`Quoted for ${quotedFor.individual_additional}`).toBe("Quoted for a second car");
  });

  it("has a label and a phrase for every buyer the API accepts", () => {
    for (const ownerType of OWNER_TYPES) {
      expect(ownerTypeLabel[ownerType]).toBeTruthy();
      expect(boughtAs[ownerType]).toBeTruthy();
      expect(quotedFor[ownerType]).toBeTruthy();
    }
  });
});
