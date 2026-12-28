import { describe, expect, it } from "vitest";
import { PURCHASE_PARAMS, purchaseHref, withPurchase } from "@/lib/purchase-link";
import type { FairPriceInput } from "@/services/fairquote";

const purchase: FairPriceInput = {
  variantId: "thar-lx-4wd-at",
  pincode: "500084",
  ownerType: "individual",
  payment: "cash",
};

describe("purchaseHref", () => {
  it("carries the whole purchase to the next page", () => {
    expect(purchaseHref("/compare", purchase)).toBe(
      "/compare?car=thar-lx-4wd-at&pincode=500084&buyer=individual&payment=cash",
    );
  });

  it("keeps a second car and a loan, which change the price", () => {
    const href = purchaseHref("/calculator", {
      ...purchase,
      ownerType: "individual_additional",
      payment: "loan",
    });

    expect(new URL(href, "https://app.test").searchParams.get("buyer")).toBe(
      "individual_additional",
    );
    expect(new URL(href, "https://app.test").searchParams.get("payment")).toBe("loan");
  });

  it("escapes a car id so it survives the round trip", () => {
    const href = purchaseHref("/compare", { ...purchase, variantId: "tata/nexon ev" });

    expect(href).toContain("car=tata%2Fnexon+ev");
    expect(new URL(href, "https://app.test").searchParams.get("car")).toBe("tata/nexon ev");
  });

  it("names the parameters the receiving page reads", () => {
    const params = new URL(purchaseHref("/compare", purchase), "https://app.test").searchParams;

    expect([...params.keys()]).toEqual(Object.values(PURCHASE_PARAMS));
  });
});

describe("a link to a page that names its cars itself", () => {
  it("adds only what was given, after what is there", () => {
    expect(withPurchase("/cars/creta", {})).toBe("/cars/creta");
    expect(withPurchase("/cars/creta", { pincode: "500084" })).toBe("/cars/creta?pincode=500084");
    expect(withPurchase("/compare-cars?cars=a,b", { ownerType: "company", payment: "loan" })).toBe(
      "/compare-cars?cars=a,b&buyer=company&payment=loan",
    );
  });
});
