/** What a car's insurance covers. Two premiums compare only when all of it is the same. */
import { z } from "zod";

export const INSURANCE_COVERS = ["comprehensive", "third_party"] as const;
export const INSURANCE_ADD_ONS = [
  "zero_depreciation",
  "engine_protection",
  "return_to_invoice",
  "consumables",
  "roadside_assistance",
  "key_loss",
  "tyre_protection",
  "no_claim_bonus",
] as const;

/** `years` is how long the cover itself lasts, not the third-party part a new car always has. */
export const insuranceDetails = z
  .strictObject({
    cover: z.enum(INSURANCE_COVERS),
    years: z.number().int().min(1).max(5),
    addOns: z
      .array(z.enum(INSURANCE_ADD_ONS))
      .max(INSURANCE_ADD_ONS.length)
      .refine((all) => new Set(all).size === all.length, "each add-on may appear once"),
  })
  .nullable()
  .default(null);
export type InsuranceDetails = {
  cover: (typeof INSURANCE_COVERS)[number];
  years: number;
  /** Empty = none; that is known, and different from a quote that doesn't say. */
  addOns: (typeof INSURANCE_ADD_ONS)[number][];
};

/** "comprehensive|1|engine_protection,zero_depreciation": the same for the same cover. */
export const insurancePackage = ({ cover, years, addOns }: InsuranceDetails): string =>
  [cover, String(years), [...addOns].sort().join(",")].join("|");

/** Reads a package back; the parts were checked when it was made. */
export function readInsurancePackage(text: string): InsuranceDetails {
  const [cover = "", years = "", addOns = ""] = text.split("|");
  return {
    cover: cover as InsuranceDetails["cover"],
    years: Number(years),
    addOns: addOns === "" ? [] : (addOns.split(",") as InsuranceDetails["addOns"]),
  };
}
